import { NextResponse } from "next/server";
import { forbidden, jsonError } from "@/lib/api";
import { hasAdminPermission } from "@/lib/auth/admin";
import { createDatabaseClient, type MongoRow } from "@/lib/mongodb";
import { listUsers } from "@/lib/users";

export async function GET() {
  const session = await hasAdminPermission("audit.read");
  if (!session) return forbidden();

  const [{ data: logs, error }, users] = await Promise.all([
    createDatabaseClient()
      .from("admin_audit_logs")
      .select("id, actor_id, action, target_user_id, details, created_at")
      .order("created_at", { ascending: false })
      .limit(25),
    listUsers(),
  ]);
  if (error) return jsonError("Failed to load audit logs.", 500);

  const nameById = new Map(users.map((user) => [user.id, user.username?.trim() || user.mobile]));
  const nameOf = (id: string) => nameById.get(id) ?? id;

  return NextResponse.json({
    logs: logs.map((log: MongoRow) => ({
      id: log.id,
      action: log.action,
      actorName: log.actor_id ? nameOf(log.actor_id) : "System",
      targetName: log.target_user_id ? nameOf(log.target_user_id) : null,
      details: log.details,
      createdAt: log.created_at,
    })),
  });
}
