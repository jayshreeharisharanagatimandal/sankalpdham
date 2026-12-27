import { NextResponse } from "next/server";
import { forbidden, jsonError } from "@/lib/api";
import { getSuperAdminSession } from "@/lib/auth/admin";
import { CORE_PERMISSIONS } from "@/lib/auth/permissions";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

export async function DELETE(_request: Request, context: { params: Promise<{ code: string }> }) {
  const session = await getSuperAdminSession();
  if (!session) return forbidden();

  const { code } = await context.params;
  if (CORE_PERMISSIONS.has(code)) return jsonError(`Core permission "${code}" cannot be deleted.`, 400);

  const { error } = await createDatabaseClient().from("admin_permissions").delete().eq("code", code);
  if (error) return jsonError("Failed to delete permission.", 500);

  await recordAuditLog({ actorId: session.userId, action: "permission.deleted", details: { code } });
  return NextResponse.json({ ok: true });
}
