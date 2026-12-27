import { NextResponse } from "next/server";
import { UUID_RE, cleanText, forbidden, invalidBody, jsonError, readJson } from "@/lib/api";
import { hasAdminPermission } from "@/lib/auth/admin";
import { isSuperAdminMobile } from "@/lib/auth/mobile";
import { createDatabaseClient, recordAuditLog, type MongoRow } from "@/lib/mongodb";
import { findUser, updateUser } from "@/lib/users";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await hasAdminPermission("users.manage");
  if (!session) return forbidden();

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError("Invalid user id.", 400);

  const body = await readJson(request);
  if (!body) return invalidBody();
  const roleCode = typeof body.roleCode === "string" ? body.roleCode.trim() : undefined;
  const active = typeof body.active === "boolean" ? body.active : undefined;
  const username = cleanText(body.username);

  const admin = createDatabaseClient();
  const [target, currentRoles] = await Promise.all([
    findUser(id),
    admin.from("admin_user_roles").select("role_code").eq("user_id", id),
  ]);
  if (currentRoles.error) return jsonError("Failed to inspect user role.", 500);
  if (!target) return jsonError("Failed to inspect user account.", 500);

  const actorIsSuperAdmin = session.role === "super_admin";
  const targetIsSuperAdmin =
    isSuperAdminMobile(target.mobile) || currentRoles.data.some((r: MongoRow) => r.role_code === "super_admin");
  if (targetIsSuperAdmin && !actorIsSuperAdmin) return jsonError("Only a Super Admin can modify a Super Admin account.", 403);

  if (id === session.userId) {
    if (active === false) return jsonError("You cannot deactivate your own account.", 400);
    if (roleCode !== undefined && roleCode !== session.role) return jsonError("You cannot change your own role.", 400);
  }

  if (roleCode !== undefined) {
    if (roleCode === "super_admin" && !actorIsSuperAdmin) return jsonError("Only a Super Admin can assign the super_admin role.", 403);

    const { data: role } = await admin.from("admin_roles").select("code").eq("code", roleCode).maybeSingle();
    if (!role) return jsonError("Role does not exist.", 400);

    const { error: deleteError } = await admin.from("admin_user_roles").delete().eq("user_id", id);
    if (deleteError) return jsonError("Failed to update user role.", 500);
    const { error: insertError } = await admin.from("admin_user_roles").insert({ user_id: id, role_code: roleCode });
    if (insertError) return jsonError("Failed to assign new role.", 500);
  }

  if (active !== undefined || username) {
    await updateUser(id, { ...(active !== undefined && { active }), ...(username && { username }) });
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "user.updated",
    targetUserId: id,
    details: { ...(roleCode !== undefined && { roleCode }), ...(active !== undefined && { active }) },
  });
  return NextResponse.json({ ok: true });
}
