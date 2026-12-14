import { MongoClient } from "mongodb";
import { randomBytes, randomUUID, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
const scrypt = promisify(scryptCallback);
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "sankalpdham";
const mobile = (process.env.ADMIN_MOBILE || "9909520532").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "").replace(/^0(?=\d{10}$)/, "");
const username = process.env.ADMIN_USERNAME || "Super Admin";
const password = process.env.ADMIN_PASSWORD;
if (!uri) {
  throw new Error("MONGODB_URI is missing. Add the rotated MongoDB Atlas connection string to your local .env.local file, then run npm run seed:admin again. Vercel environment variables are not available to this local command.");
}
if (mobile !== "9909520532") throw new Error("The super admin mobile must be 9909520532.");
if (!password) throw new Error("Set ADMIN_PASSWORD before seeding.");
const salt = randomBytes(16).toString("hex");
const passwordHash = `${salt}:${(await scrypt(password, salt, 64)).toString("hex")}`;
const permissions = [
  ["dashboard.view", "Open the admin app."], ["folders.manage", "Manage folders."],
  ["donations.view", "View donations."], ["donations.write", "Manage donations."],
  ["expenses.view", "View expenses."], ["expenses.write", "Manage expenses."],
  ["analytics.view", "View reports."], ["users.read", "View users."],
  ["users.manage", "Manage users."], ["roles.manage", "Manage roles and permissions."],
  ["audit.read", "View activity logs."], ["settings.manage", "Manage settings."],
  ["data_entry.view", "Open data entry."], ["data_entry.write", "Enter records."],
].map(([code, description]) => ({ code, description }));
const client = new MongoClient(uri);
await client.connect();
try {
  const db = client.db(dbName); const now = new Date().toISOString();
  await Promise.all([
    db.collection("users").createIndex({ mobile: 1 }, { unique: true }),
    db.collection("roles").createIndex({ code: 1 }, { unique: true }),
    db.collection("permissions").createIndex({ code: 1 }, { unique: true }),
    db.collection("rolePermissions").createIndex({ role_code: 1, permission_code: 1 }, { unique: true }),
    db.collection("userRoles").createIndex({ user_id: 1, role_code: 1 }, { unique: true }),
  ]);
  await db.collection("permissions").bulkWrite(permissions.map((p) => ({ updateOne: { filter: { code: p.code }, update: { $set: p }, upsert: true } })));
  const roles = [
    { code: "super_admin", name: "Super Admin", description: "All permissions, including permissions added later." },
    { code: "admin", name: "Admin", description: "Manage day-to-day administration." },
    { code: "data_entry", name: "Data Entry", description: "Enter donation and expense records." },
  ];
  await db.collection("roles").bulkWrite(roles.map((role) => ({ updateOne: { filter: { code: role.code }, update: { $set: role }, upsert: true } })));
  const adminCodes = ["dashboard.view", "folders.manage", "donations.view", "donations.write", "expenses.view", "expenses.write", "analytics.view", "users.read"];
  const entryCodes = ["dashboard.view", "donations.view", "donations.write", "expenses.view", "expenses.write", "data_entry.view", "data_entry.write"];
  const pairs = [...permissions.map((p) => ["super_admin", p.code]), ...adminCodes.map((c) => ["admin", c]), ...entryCodes.map((c) => ["data_entry", c])];
  await db.collection("rolePermissions").bulkWrite(pairs.map(([role_code, permission_code]) => ({ updateOne: { filter: { role_code, permission_code }, update: { $setOnInsert: { role_code, permission_code } }, upsert: true } })), { ordered: false });
  const existingUser = await db.collection("users").findOne({ mobile });
  const userId = existingUser?.id || randomUUID();
  await db.collection("users").updateOne({ mobile }, { $set: { id: userId, mobile, username, password_hash: passwordHash, active: true, updated_at: now }, $setOnInsert: { created_at: now, contact_email: process.env.ADMIN_CONTACT_EMAIL?.trim() || "", last_sign_in_at: null } }, { upsert: true });
  await db.collection("userRoles").updateOne({ user_id: userId, role_code: "super_admin" }, { $setOnInsert: { user_id: userId, role_code: "super_admin", created_at: now } }, { upsert: true });
  console.log(`Seeded super admin for mobile ${mobile} in database ${dbName}.`);
} finally { await client.close(); }
