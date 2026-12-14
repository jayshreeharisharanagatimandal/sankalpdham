import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const confirmation = process.env.RESET_DATABASE_CONFIRM;
const rawMobile = process.env.ADMIN_MOBILE?.trim() || "9909520532";
const password = process.env.ADMIN_PASSWORD;
const username = process.env.ADMIN_USERNAME?.trim() || "Super Admin";
const contactEmail = process.env.ADMIN_CONTACT_EMAIL?.trim().toLowerCase() || "";
const CONFIRMATION_PHRASE = "DELETE_ALL_APP_DATA_AND_USERS";

function normalizeMobile(input) {
  const digits = input.replace(/[^\d]/g, "");
  if (!digits) return null;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

const mobile = rawMobile ? normalizeMobile(rawMobile) : null;
const phone = mobile
  ? mobile.length === 10
    ? `+91${mobile}`
    : `+${mobile}`
  : null;

if (!supabaseUrl || !secretKey) {
  throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY first.");
}
if (confirmation !== CONFIRMATION_PHRASE) {
  throw new Error(`Reset stopped. Set RESET_DATABASE_CONFIRM=${CONFIRMATION_PHRASE} to confirm.`);
}
if (!mobile || !phone || !username || username.length > 120) {
  throw new Error("Provide a valid ADMIN_MOBILE and an ADMIN_USERNAME under 120 characters.");
}
if (!password || password.length < 6) {
  throw new Error("ADMIN_PASSWORD is required and must be at least 6 characters for Supabase Auth.");
}
if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
  throw new Error("ADMIN_CONTACT_EMAIL is not a valid email address.");
}

const supabase = createClient(supabaseUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function listAllUsers() {
  const users = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}

async function deleteRows(table, key) {
  const { error, count } = await supabase
    .from(table)
    .delete({ count: "exact" })
    .not(key, "is", null);
  if (error) throw new Error(`Could not clear public.${table}: ${error.message}`);
  console.log(`Cleared public.${table}${typeof count === "number" ? ` (${count} rows)` : ""}.`);
}

async function insertRows(table, rows) {
  const { error } = await supabase.from(table).insert(rows);
  if (error) throw new Error(`Could not seed public.${table}: ${error.message}`);
}

const users = await listAllUsers();
const requiredTables = [
  ["admin_audit_logs", "id"],
  ["donations", "id"],
  ["expenses", "id"],
  ["folders", "id"],
  ["admin_user_roles", "user_id"],
  ["admin_role_permissions", "role_code"],
  ["admin_roles", "code"],
  ["admin_permissions", "code"],
];
for (const [table, key] of requiredTables) {
  const { error } = await supabase.from(table).select(key).limit(1);
  if (error) throw new Error(`Reset stopped before deleting data; public.${table} is unavailable: ${error.message}`);
}

console.log(`Reset target: ${supabaseUrl}`);
console.log(`This will delete ${users.length} Auth account(s) and all app data before seeding ${mobile}.`);

// Clear dependent and transactional data before the role and permission catalogs.
await deleteRows("admin_audit_logs", "id");
await deleteRows("donations", "id");
await deleteRows("expenses", "id");
await deleteRows("folders", "id");
await deleteRows("admin_user_roles", "user_id");
await deleteRows("admin_role_permissions", "role_code");
await deleteRows("admin_roles", "code");
await deleteRows("admin_permissions", "code");

for (const user of users) {
  const { error } = await supabase.auth.admin.deleteUser(user.id);
  if (error) throw new Error(`Could not delete Auth account ${user.id}: ${error.message}`);
}
console.log(`Deleted ${users.length} Auth account(s).`);

const roles = [
  { code: "super_admin", name: "Super Admin", description: "Full access to all admin capabilities." },
  { code: "admin", name: "Admin", description: "Manage folders, donations, expenses, users, and reports." },
  { code: "data_entry", name: "Data Entry", description: "Enter donation and expense records." },
];

const permissions = [
  ["dashboard.view", "Open the admin dashboard."],
  ["folders.manage", "Create, rename, and delete fund folders."],
  ["donations.view", "View donations."],
  ["donations.write", "Add, edit, and delete donations."],
  ["expenses.view", "View expenses."],
  ["expenses.write", "Add, edit, and delete expenses."],
  ["analytics.view", "View income and expense reports."],
  ["users.read", "View the user directory."],
  ["users.manage", "Create, update, and deactivate users."],
  ["roles.manage", "Manage roles and permissions."],
  ["audit.read", "View administrative activity logs."],
  ["settings.manage", "Manage administrative settings."],
  ["data_entry.view", "Open the data-entry workspace."],
  ["data_entry.write", "Enter donation and expense records."],
].map(([code, description]) => ({ code, description }));

await insertRows("admin_roles", roles);
await insertRows("admin_permissions", permissions);

const permissionsByRole = {
  super_admin: permissions.map(({ code }) => code),
  admin: [
    "dashboard.view", "folders.manage", "donations.view", "donations.write",
    "expenses.view", "expenses.write", "analytics.view", "users.read",
  ],
  data_entry: [
    "dashboard.view", "donations.view", "donations.write", "expenses.view", "expenses.write",
    "data_entry.view", "data_entry.write",
  ],
};

const rolePermissionRows = Object.entries(permissionsByRole).flatMap(([role_code, codes]) =>
  codes.map((permission_code) => ({ role_code, permission_code })),
);
const { error: permissionsError } = await supabase
  .from("admin_role_permissions")
  .upsert(rolePermissionRows, { onConflict: "role_code,permission_code" });
if (permissionsError) {
  throw new Error(`Could not seed public.admin_role_permissions: ${permissionsError.message}`);
}

const { data: created, error: createError } = await supabase.auth.admin.createUser({
  phone,
  password,
  phone_confirm: true,
  user_metadata: {
    username,
    mobile,
    ...(contactEmail ? { contact_email: contactEmail } : {}),
  },
});
if (createError || !created.user) {
  throw new Error(`Could not create the Super Admin account: ${createError?.message ?? "No user returned."}`);
}

const { error: assignmentError } = await supabase.from("admin_user_roles").insert({
  user_id: created.user.id,
  role_code: "super_admin",
});
if (assignmentError) {
  throw new Error(`Super Admin was created but its role could not be assigned: ${assignmentError.message}`);
}

console.log(`Reset complete. Super Admin ${username} can sign in with ${mobile}.`);
