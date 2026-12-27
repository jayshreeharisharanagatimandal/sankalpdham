import { pathToFileURL } from "node:url";
import { MongoClient } from "mongodb";

/** Creates any missing database indexes. Safe to run again: existing ones are left alone. */
export async function ensureIndexes(db) {
  const unique = { unique: true };
  await Promise.all([
    db.collection("users").createIndex({ mobile: 1 }, unique),
    db.collection("users").createIndex({ id: 1 }),
    db.collection("roles").createIndex({ code: 1 }, unique),
    db.collection("permissions").createIndex({ code: 1 }, unique),
    db.collection("rolePermissions").createIndex({ role_code: 1, permission_code: 1 }, unique),
    db.collection("userRoles").createIndex({ user_id: 1, role_code: 1 }, unique),
    db.collection("sessions").createIndex({ token_hash: 1 }, unique),
    db.collection("sessions").createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection("auditLogs").createIndex({ created_at: -1 }),
    ...[["donations", "donated_at"], ["expenses", "expense_at"]].flatMap(([name, date]) => [
      db.collection(name).createIndex({ id: 1 }),
      db.collection(name).createIndex({ [date]: -1, created_at: -1 }),
      db.collection(name).createIndex({ created_by: 1, [date]: -1, created_at: -1 }),
      db.collection(name).createIndex({ folder_id: 1, created_by: 1, [date]: -1 }),
    ]),
  ]);
}

// Run directly: npm run db:indexes
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Set MONGODB_URI before creating indexes.");
  const client = new MongoClient(uri);
  await client.connect();
  try {
    await ensureIndexes(client.db(process.env.MONGODB_DB || "sankalpdham"));
    console.log("Database indexes are ready.");
  } finally {
    await client.close();
  }
}
