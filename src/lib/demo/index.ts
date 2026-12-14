/**
 * Local demo mode.
 *
 * Set DEMO_MODE=1 in .env.local to run the admin without Supabase: you are
 * signed in automatically and the app uses an in-memory sample database
 * (reset whenever the dev server restarts). It is ignored in production builds.
 */
import type { AdminSession } from "@/lib/auth/admin";

export function isDemoMode() {
  return process.env.DEMO_MODE === "1" && process.env.NODE_ENV !== "production";
}

const DEMO_SESSION_ID = "00000000-0000-4000-8000-000000000001";

export const DEMO_SESSION: AdminSession = {
  userId: DEMO_SESSION_ID,
  userName: "Demo Admin",
  mobile: "9876543210",
  role: "super_admin",
  roleName: "Super Admin (demo)",
  permissions: [
    "dashboard.view",
    "analytics.view",
    "donations.view",
    "donations.write",
    "expenses.view",
    "expenses.write",
    "users.read",
    "users.manage",
    "roles.manage",
    "audit.read",
  ],
};

type Row = Record<string, unknown>;
type Result = { data: unknown; error: null | { message: string }; count?: number | null };

const PERMS: [string, string][] = [
  ["dashboard.view", "Open the admin dashboard."],
  ["analytics.view", "View income and expense reports."],
  ["donations.view", "View the donations list and totals."],
  ["donations.write", "Add, edit and delete donation records."],
  ["expenses.view", "View the expenses list and totals."],
  ["expenses.write", "Add, edit and delete expense records."],
  ["users.read", "View users and their roles."],
  ["users.manage", "Create users and change their access."],
  ["roles.manage", "Manage roles and permissions."],
  ["audit.read", "View the activity log."],
];

const DEMO_USERS = [
  { id: DEMO_SESSION_ID, phone: "+919909520532", name: "Demo Admin", role: "super_admin" },
  { id: "00000000-0000-4000-8000-000000000002", phone: "+919876543210", name: "Ravi Patel", role: "data_entry" },
  { id: "00000000-0000-4000-8000-000000000003", phone: "+919876543211", name: "Meena Shah", role: "admin" },
];

function isoDaysAgo(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function seed(): Record<string, Row[]> {
  const donors = [
    ["Ramesh Sharma", 1100, "offline"], ["Sunita Devi", 501, "upi"], ["Mahesh Patel", 2100, "upi"],
    ["Geeta Ben", 251, "offline"], ["Anil Kumar", 5100, "bank_transfer"], ["Kavita Joshi", 1501, "online"],
    ["Suresh Yadav", 101, "offline"], ["Meena Agarwal", 11000, "cheque"], ["Rajesh Gupta", 751, "upi"],
    ["Lakshmi Iyer", 2500, "online"], ["Vijay Singh", 1100, "offline"], ["Pooja Mehta", 351, "upi"],
    ["Harish Chandra", 21000, "bank_transfer"], ["Asha Rani", 201, "offline"], ["Dinesh Verma", 1001, "upi"],
  ] as const;
  const costs = [
    ["Flowers for morning aarti", 450, "offline"], ["Prasad - sweets", 1200, "offline"],
    ["Electricity bill", 3850, "online"], ["Ghee and oil for diya", 980, "upi"],
    ["Cleaning staff salary", 6000, "bank_transfer"], ["Water tanker", 700, "offline"],
    ["Bhandara groceries", 8400, "upi"], ["Sound system repair", 1500, "offline"],
  ] as const;
  const now = new Date().toISOString();
  return {
    donations: donors.map(([donor_name, amount, mode], i) => ({
      id: crypto.randomUUID(), donor_name, amount, mode,
      receipt_no: i % 3 === 0 ? `RCP-${1001 + i}` : null,
      notes: i === 7 ? "For Navratri celebration" : null,
      donated_at: isoDaysAgo(i * 3), created_at: now, created_by: DEMO_SESSION.userId,
    })),
    expenses: costs.map(([description, amount, mode], i) => ({
      id: crypto.randomUUID(), description, amount, mode, proof_path: null, proof_url: null,
      expense_at: isoDaysAgo(i * 4 + 1), created_at: now, created_by: DEMO_SESSION.userId,
    })),
    admin_audit_logs: [],
    admin_roles: [
      { code: "super_admin", name: "Super Admin", description: "Full access" },
      { code: "admin", name: "Admin", description: "Manages donations, expenses and users" },
      { code: "data_entry", name: "Data Entry", description: "Adds donations and expenses" },
    ],
    admin_permissions: PERMS.map(([code, description]) => ({ code, description })),
    admin_role_permissions: [
      ...PERMS.map(([code]) => ({ role_code: "super_admin", permission_code: code })),
      ...["dashboard.view", "analytics.view", "donations.view", "donations.write", "expenses.view", "expenses.write", "users.read"]
        .map((code) => ({ role_code: "admin", permission_code: code })),
      ...["dashboard.view", "donations.view", "donations.write", "expenses.view", "expenses.write"]
        .map((code) => ({ role_code: "data_entry", permission_code: code })),
    ],
    admin_user_roles: DEMO_USERS.map((u) => ({ user_id: u.id, role_code: u.role })),
  };
}

const g = globalThis as unknown as { __sankalpDemoDb?: Record<string, Row[]> };
function db() {
  g.__sankalpDemoDb ??= seed();
  return g.__sankalpDemoDb;
}

function likeToRegex(pattern: string) {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".");
  return new RegExp(`^${escaped}$`, "i");
}

class DemoQuery implements PromiseLike<Result> {
  private filters: ((r: Row) => boolean)[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private rangeFrom: number | null = null;
  private rangeTo: number | null = null;
  private wantCount = false;
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: Row | Row[] | null = null;
  private returnRows = false;
  private singleMode: "single" | "maybe" | null = null;

  constructor(private table: string) {}

  select(_cols?: string, opts?: { count?: string }) {
    if (this.op === "select") this.wantCount = Boolean(opts?.count);
    else this.returnRows = true;
    return this;
  }
  insert(row: Row | Row[]) { this.op = "insert"; this.payload = row; return this; }
  update(row: Row) { this.op = "update"; this.payload = row; return this; }
  delete() { this.op = "delete"; return this; }
  eq(col: string, v: unknown) { this.filters.push((r) => r[col] === v); return this; }
  gte(col: string, v: string) { this.filters.push((r) => String(r[col]) >= v); return this; }
  lte(col: string, v: string) { this.filters.push((r) => String(r[col]) <= v); return this; }
  in(col: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[col])); return this; }
  ilike(col: string, p: string) { const re = likeToRegex(p); this.filters.push((r) => re.test(String(r[col] ?? ""))); return this; }
  or(expr: string) {
    const parts = expr.split(",").map((s) => {
      const [col, , ...rest] = s.split(".");
      return { col, re: likeToRegex(rest.join(".")) };
    });
    this.filters.push((r) => parts.some(({ col, re }) => re.test(String(r[col] ?? ""))));
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) { this.orders.push({ col, asc: opts?.ascending ?? true }); return this; }
  range(a: number, b: number) { this.rangeFrom = a; this.rangeTo = b; return this; }
  limit(n: number) { this.rangeFrom = 0; this.rangeTo = n - 1; return this; }
  single() { this.singleMode = "single"; return this; }
  maybeSingle() { this.singleMode = "maybe"; return this; }

  private run(): Result {
    const tables = db();
    const rows = (tables[this.table] ??= []);
    const match = (r: Row) => this.filters.every((f) => f(r));
    let out: Row[];

    if (this.op === "insert") {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      out = list.map((r) => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...r }));
      rows.push(...out);
    } else if (this.op === "update") {
      out = rows.filter(match);
      out.forEach((r) => Object.assign(r, this.payload, { updated_at: new Date().toISOString() }));
    } else if (this.op === "delete") {
      out = rows.filter(match);
      tables[this.table] = rows.filter((r) => !match(r));
    } else {
      out = rows.filter(match);
      for (const { col, asc } of [...this.orders].reverse()) {
        out = [...out].sort((a, b) => {
          const x = String(a[col] ?? ""), y = String(b[col] ?? "");
          return asc ? x.localeCompare(y) : y.localeCompare(x);
        });
      }
    }

    const count = out.length;
    if (this.op === "select" && this.rangeFrom !== null) out = out.slice(this.rangeFrom, (this.rangeTo ?? 0) + 1);
    const copy = out.map((r) => ({ ...r }));

    if (this.singleMode) {
      if (!copy[0] && this.singleMode === "single") return { data: null, error: { message: "Row not found" } };
      return { data: copy[0] ?? null, error: null };
    }
    const data = this.op === "select" || this.returnRows ? copy : null;
    return { data, error: null, count: this.wantCount ? count : null };
  }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => this.run()).then(ok, fail);
  }
}

type DemoAuthUser = {
  id: string;
  phone: string;
  user_metadata: { username?: string; mobile?: string; contact_email?: string };
  banned_until: string | null;
  created_at: string;
  last_sign_in_at: string | null;
};

const ga = globalThis as unknown as { __sankalpDemoUsers?: DemoAuthUser[] };
function authUsers() {
  ga.__sankalpDemoUsers ??= DEMO_USERS.map((u, i) => ({
    id: u.id,
    phone: u.phone,
    user_metadata: { username: u.name, mobile: u.phone.slice(-10) },
    banned_until: null,
    created_at: new Date(Date.now() - (i + 1) * 86400000 * 9).toISOString(),
    last_sign_in_at: i === 2 ? null : new Date().toISOString(),
  }));
  return ga.__sankalpDemoUsers;
}

/** Minimal stand-in for the Supabase admin client, covering the queries this app makes. */
export function createDemoClient() {
  return {
    from: (table: string) => new DemoQuery(table),
    storage: { from: () => ({ remove: async () => ({ data: null, error: null }) }) },
    auth: {
      admin: {
        listUsers: async () => ({ data: { users: authUsers() }, error: null }),
        createUser: async (attrs: { phone: string; user_metadata?: DemoAuthUser["user_metadata"] }) => {
          const user: DemoAuthUser = {
            id: crypto.randomUUID(),
            phone: attrs.phone,
            user_metadata: attrs.user_metadata ?? {},
            banned_until: null,
            created_at: new Date().toISOString(),
            last_sign_in_at: null,
          };
          authUsers().push(user);
          return { data: { user }, error: null };
        },
        getUserById: async (id: string) => {
          const user = authUsers().find((u) => u.id === id);
          return user
            ? { data: { user }, error: null }
            : { data: { user: null }, error: { message: "User not found" } };
        },
        updateUserById: async (id: string, attrs: { ban_duration?: string; user_metadata?: Partial<DemoAuthUser["user_metadata"]> }) => {
          const user = authUsers().find((u) => u.id === id);
          if (!user) return { data: { user: null }, error: { message: "User not found" } };
          if (attrs.ban_duration) {
            user.banned_until = attrs.ban_duration === "none" ? null : new Date(Date.now() + 1e12).toISOString();
          }
          if (attrs.user_metadata) user.user_metadata = { ...user.user_metadata, ...attrs.user_metadata };
          return { data: { user }, error: null };
        },
        deleteUser: async (id: string) => {
          ga.__sankalpDemoUsers = authUsers().filter((u) => u.id !== id);
          return { data: null, error: null };
        },
      },
    },
  };
}
