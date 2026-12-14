import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { createDatabaseClient } from "@/lib/mongodb";

export async function GET() {
  const session = await hasAdminPermission("audit.read");
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const admin = createDatabaseClient();
  const [{ data: logs, error: logsError }, { data: usersData }] =
    await Promise.all([
      admin
        .from("admin_audit_logs")
        .select("id, actor_id, action, target_user_id, details, created_at")
        .order("created_at", { ascending: false })
        .limit(25),
      admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);

  if (logsError) {
    return NextResponse.json(
      { error: "Failed to load audit logs." },
      { status: 500 },
    );
  }

  const userNameById = new Map(
    (usersData?.users ?? []).map((u: import("@/lib/mongodb").MongoRow) => [
      u.id,
      typeof u.user_metadata?.username === "string" && u.user_metadata.username.trim()
        ? u.user_metadata.username
        : typeof u.user_metadata?.full_name === "string" && u.user_metadata.full_name.trim()
          ? u.user_metadata.full_name
          : u.phone ?? u.id,
    ]),
  );

  return NextResponse.json({
    logs: (logs ?? []).map((log: import("@/lib/mongodb").MongoRow) => ({
      id: log.id,
      action: log.action,
      actorName: log.actor_id ? (userNameById.get(log.actor_id) ?? log.actor_id) : "System",
      targetName: log.target_user_id
        ? (userNameById.get(log.target_user_id) ?? log.target_user_id)
        : null,
      details: log.details,
      createdAt: log.created_at,
    })),
  });
}
