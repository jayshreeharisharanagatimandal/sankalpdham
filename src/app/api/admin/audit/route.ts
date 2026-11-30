import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const session = await hasAdminPermission("audit.read");
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const admin = createAdminClient();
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

  const emailById = new Map(
    (usersData?.users ?? []).map((u) => [u.id, u.email ?? u.id]),
  );

  return NextResponse.json({
    logs: (logs ?? []).map((log) => ({
      id: log.id,
      action: log.action,
      actorEmail: log.actor_id ? (emailById.get(log.actor_id) ?? log.actor_id) : "System",
      targetEmail: log.target_user_id
        ? (emailById.get(log.target_user_id) ?? log.target_user_id)
        : null,
      details: log.details,
      createdAt: log.created_at,
    })),
  });
}
