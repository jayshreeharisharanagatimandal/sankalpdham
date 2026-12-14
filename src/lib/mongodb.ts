import { MongoClient, type Db, type Document, type Filter, type UpdateFilter } from "mongodb";

const globalMongo = globalThis as typeof globalThis & { __mongoClient?: MongoClient; __mongoDb?: Db; __mongoReady?: Promise<void> };
const collectionNames: Record<string, string> = {
  donations: "donations", expenses: "expenses", folders: "folders",
  admin_roles: "roles", admin_permissions: "permissions", admin_role_permissions: "rolePermissions",
  admin_user_roles: "userRoles", admin_audit_logs: "auditLogs",
};

export async function getDb() {
  if (!globalMongo.__mongoDb) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is required");
    globalMongo.__mongoClient ??= new MongoClient(uri, { maxPoolSize: 10, minPoolSize: 0, maxIdleTimeMS: 30_000 });
    await globalMongo.__mongoClient.connect();
    globalMongo.__mongoDb = globalMongo.__mongoClient.db(process.env.MONGODB_DB || "sankalpdham");
    globalMongo.__mongoReady = Promise.all([
      globalMongo.__mongoDb.collection("users").createIndex({ mobile: 1 }, { unique: true }),
      globalMongo.__mongoDb.collection("roles").createIndex({ code: 1 }, { unique: true }),
      globalMongo.__mongoDb.collection("permissions").createIndex({ code: 1 }, { unique: true }),
      globalMongo.__mongoDb.collection("rolePermissions").createIndex({ role_code: 1, permission_code: 1 }, { unique: true }),
      globalMongo.__mongoDb.collection("userRoles").createIndex({ user_id: 1, role_code: 1 }, { unique: true }),
      globalMongo.__mongoDb.collection("sessions").createIndex({ token_hash: 1 }, { unique: true }),
      globalMongo.__mongoDb.collection("sessions").createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
      globalMongo.__mongoDb.collection("donations").createIndex({ donated_at: -1, created_at: -1 }),
      globalMongo.__mongoDb.collection("donations").createIndex({ created_by: 1, donated_at: -1, created_at: -1 }),
      globalMongo.__mongoDb.collection("donations").createIndex({ folder_id: 1, created_by: 1, donated_at: -1 }),
      globalMongo.__mongoDb.collection("expenses").createIndex({ expense_at: -1, created_at: -1 }),
      globalMongo.__mongoDb.collection("expenses").createIndex({ created_by: 1, expense_at: -1, created_at: -1 }),
      globalMongo.__mongoDb.collection("expenses").createIndex({ folder_id: 1, created_by: 1, expense_at: -1 }),
    ]).then(() => undefined);
  }
  await globalMongo.__mongoReady;
  return globalMongo.__mongoDb;
}

// The API routes intentionally keep their existing JSON-shaped records.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
export type MongoRow = Row;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Result = { data: any; error: null | { message: string }; count?: number | null };
const clone = (doc: Document): Row => { const rest = { ...doc }; delete rest._id; return rest as Row; };

class MongoQuery implements PromiseLike<Result> {
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private query: Filter<Document> = {};
  private payload: Row | Row[] = {};
  private sortSpec: Record<string, 1 | -1> = {};
  private skipCount = 0; private limitCount = 0; private countRequested = false;
  private returnRows = false; private mode: "single" | "maybe" | null = null;
  constructor(private table: string) {}
  select(_fields?: string, opts?: { count?: string }) { this.countRequested ||= Boolean(opts?.count); if (this.op !== "select") this.returnRows = true; return this; }
  insert(rows: Row | Row[]) { this.op = "insert"; this.payload = rows; return this; }
  update(row: Row) { this.op = "update"; this.payload = row; return this; }
  delete() { this.op = "delete"; return this; }
  upsert(rows: Row | Row[], _options?: { onConflict?: string }) { void _options; this.op = "upsert"; this.payload = rows; return this; }
  eq(key: string, value: unknown) { this.add(key, { $eq: value }); return this; }
  gte(key: string, value: unknown) { this.add(key, { $gte: value }); return this; }
  lte(key: string, value: unknown) { this.add(key, { $lte: value }); return this; }
  in(key: string, values: unknown[]) { this.add(key, { $in: values }); return this; }
  not(key: string, operator: string, value: unknown) { this.add(key, operator === "is" && value === null ? { $ne: null } : { $ne: value }); return this; }
  ilike(key: string, pattern: string) { this.add(key, { $regex: pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, "."), $options: "i" }); return this; }
  or(expression: string) { const ors = expression.split(",").map((part) => { const [field, , ...rest] = part.split("."); const pattern = rest.join("."); return { [field]: { $regex: pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, "."), $options: "i" } }; }); this.query = { $and: [this.query, { $or: ors }] }; return this; }
  order(key: string, options?: { ascending?: boolean }) { this.sortSpec[key] = options?.ascending === false ? -1 : 1; return this; }
  range(from: number, to: number) { this.skipCount = from; this.limitCount = to - from + 1; return this; }
  limit(n: number) { this.limitCount = n; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  private add(key: string, condition: Record<string, unknown>) { this.query = { $and: [this.query, { [key]: condition }] }; }
  private async run(): Promise<Result> {
    try {
      const db = await getDb(); const collection = db.collection(collectionNames[this.table] ?? this.table);
      let rows: Row[] = []; let count: number | null = null;
      if (this.op === "insert") {
        const values = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((r) => ({ id: r.id ?? crypto.randomUUID(), created_at: r.created_at ?? new Date().toISOString(), ...r }));
        await collection.insertMany(values); rows = values;
      } else if (this.op === "upsert") {
        const values = Array.isArray(this.payload) ? this.payload : [this.payload];
        for (const row of values) await collection.updateOne(row as Filter<Document>, { $set: row } as UpdateFilter<Document>, { upsert: true });
      } else if (this.op === "update") {
        const changes = { ...this.payload, updated_at: new Date().toISOString() };
        if (this.returnRows) rows = (await collection.find(this.query).toArray()).map((doc) => ({ ...clone(doc), ...changes }));
        await collection.updateMany(this.query, { $set: changes });
      } else if (this.op === "delete") {
        if (this.returnRows) rows = (await collection.find(this.query).toArray()).map(clone);
        await collection.deleteMany(this.query);
      } else {
        count = this.countRequested ? await collection.countDocuments(this.query) : null;
        let cursor = collection.find(this.query); if (Object.keys(this.sortSpec).length) cursor = cursor.sort(this.sortSpec);
        if (this.skipCount) cursor = cursor.skip(this.skipCount); if (this.limitCount) cursor = cursor.limit(this.limitCount);
        rows = (await cursor.toArray()).map(clone);
      }
      const data = this.op === "select" || this.returnRows ? rows : null;
      if (this.mode) return { data: rows[0] ?? null, error: !rows.length && this.mode === "single" ? { message: "Row not found" } : null, count };
      return { data, error: null, count };
    } catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : "Database operation failed" } }; }
  }
  then<A = Result, B = never>(resolve?: ((value: Result) => A | PromiseLike<A>) | null, reject?: ((reason: unknown) => B | PromiseLike<B>) | null) { return this.run().then(resolve, reject); }
}

export function createDatabaseClient() {
  const admin = {
    listUsers: async (_options?: { page?: number; perPage?: number }) => { void _options; const db = await getDb(); const users = await db.collection("users").find().toArray(); return { data: { users: users.map(userView) }, error: null as { message: string } | null }; },
    getUserById: async (id: string): Promise<{ data: { user: Row | null }; error: { message: string } | null }> => { const db = await getDb(); const user = await db.collection("users").findOne({ id }); return { data: { user: user ? userView(user) : null }, error: user ? null : { message: "User not found" } }; },
    createUser: async (attrs: { phone: string; password: string; phone_confirm?: boolean; user_metadata?: Row }): Promise<{ data: { user: Row | null }; error: { message: string } | null }> => { try { const { hashPassword } = await import("@/lib/auth/password"); const db = await getDb(); const mobile = attrs.phone.replace(/^\+91/, "").replace(/^\+/, ""); const now = new Date().toISOString(); const user = { id: crypto.randomUUID(), mobile, password_hash: await hashPassword(attrs.password), username: attrs.user_metadata?.username ?? "", contact_email: attrs.user_metadata?.contact_email ?? "", active: true, created_at: now, updated_at: now, last_sign_in_at: null }; await db.collection("users").insertOne(user); return { data: { user: userView(user) }, error: null }; } catch (error) { return { data: { user: null }, error: { message: error instanceof Error ? error.message : "Could not create user" } }; } },
    updateUserById: async (id: string, attrs: { ban_duration?: string; user_metadata?: Row; password?: string }) => { const db = await getDb(); const change: Row = {}; if (attrs.ban_duration) change.active = attrs.ban_duration === "none"; if (attrs.user_metadata?.username) change.username = attrs.user_metadata.username; if (attrs.password) { const { hashPassword } = await import("@/lib/auth/password"); change.password_hash = await hashPassword(attrs.password); } await db.collection("users").updateOne({ id }, { $set: { ...change, updated_at: new Date().toISOString() } }); const user = await db.collection("users").findOne({ id }); return { data: { user: user ? userView(user) : null }, error: user ? null : { message: "User not found" } }; },
    deleteUser: async (id: string) => { const db = await getDb(); await db.collection("users").deleteOne({ id }); await db.collection("userRoles").deleteMany({ user_id: id }); await db.collection("sessions").deleteMany({ user_id: id }); return { data: null, error: null }; },
  };
  return { from: (table: string) => new MongoQuery(table), auth: { admin } };
}

function userView(user: Document): Row { return { id: user.id, phone: `+91${user.mobile}`, user_metadata: { username: user.username, mobile: user.mobile, contact_email: user.contact_email }, banned_until: user.active === false ? "9999-01-01T00:00:00.000Z" : null, created_at: user.created_at, last_sign_in_at: user.last_sign_in_at }; }

export async function recordAuditLog(params: { actorId: string; action: string; targetUserId?: string; details?: Row }) {
  const db = await getDb(); await db.collection("auditLogs").insertOne({ id: crypto.randomUUID(), actor_id: params.actorId, action: params.action, target_user_id: params.targetUserId ?? null, details: params.details ?? {}, created_at: new Date().toISOString() });
}

export async function attachEntryAuditNames<T extends Row>(entries: T[]): Promise<(T & { created_by_name: string; updated_by_name: string | null })[]> {
  if (!entries.length) return [];
  const ids = [...new Set(entries.flatMap((entry) => [entry.created_by, entry.updated_by]).filter((id): id is string => typeof id === "string" && Boolean(id)))];
  const db = await getDb();
  const users = ids.length ? await db.collection("users").find({ id: { $in: ids } }, { projection: { id: 1, username: 1, mobile: 1 } }).toArray() : [];
  const nameById = new Map(users.map((user) => [user.id, user.username || user.mobile || "Unknown"]));
  return entries.map((entry) => ({
    ...entry,
    created_by_name: typeof entry.created_by_name === "string" && entry.created_by_name ? entry.created_by_name : typeof entry.created_by === "string" ? nameById.get(entry.created_by) ?? "Unknown" : "Unknown",
    updated_by_name: typeof entry.updated_by !== "string" ? null : typeof entry.updated_by_name === "string" && entry.updated_by_name ? entry.updated_by_name : nameById.get(entry.updated_by) ?? "Unknown",
  }));
}
