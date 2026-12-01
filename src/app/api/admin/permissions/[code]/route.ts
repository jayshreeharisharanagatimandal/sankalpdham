import { NextResponse } from "next/server";
import { hasAdminPermission, clearAdminSessionCache } from "@/lib/auth/admin";
import { createAdminClient, recordAuditLog } from "@/lib/supabase/admin";

const CORE_PERMISSIONS = new Set([
  "dashboard.view",
  "users.read",
  "users.manage",
  "roles.manage",
  "audit.read",
  "settings.manage",
  "data_entry.view",
  "data_entry.write",
]);

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ code: string }> },
) {
  const session = await hasAdminPermission("roles.manage");
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { code } = await context.params;
  if (CORE_PERMISSIONS.has(code)) {
    return NextResponse.json(
      { error: `Core permission "${code}" cannot be deleted.` },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("admin_permissions")
    .delete()
    .eq("code", code);

  if (error) {
    return NextResponse.json(
      { error: "Failed to delete permission." },
      { status: 500 },
    );
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "permission.deleted",
    details: { code },
  });

  clearAdminSessionCache();

  return NextResponse.json({ ok: true });
}
