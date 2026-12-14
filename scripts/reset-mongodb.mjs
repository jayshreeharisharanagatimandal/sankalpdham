import { MongoClient } from "mongodb";
import { spawnSync } from "node:child_process";

if (!process.argv.includes("--confirm-reset")) {
  throw new Error("This deletes every collection in MONGODB_DB. Re-run with --confirm-reset to proceed.");
}
const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("Set MONGODB_URI before resetting.");
const client = new MongoClient(uri);
await client.connect();
try {
  await client.db(process.env.MONGODB_DB || "sankalpdham").dropDatabase();
  console.log("MongoDB database cleared.");
} finally { await client.close(); }
const result = spawnSync(process.execPath, ["--env-file=.env.local", "scripts/seed-admin.mjs"], { stdio: "inherit", env: process.env });
if (result.status !== 0) process.exit(result.status || 1);
