import { NextResponse } from "next/server";
import { hasAdminPermission, clearAdminSessionCache } from "@/lib/auth/admin";
import { isSuperAdminPhone } from "@/lib/auth/mobile";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await hasAdminPermission("users.manage");
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid user id." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { roleCode, active, username } = body as Record<string, unknown>;
  const admin = createDatabaseClient();

  const { data: currentRoles, error: currentRolesError } = await admin
    .from("admin_user_roles")
    .select("role_code")
    .eq("user_id", id);

  if (currentRolesError) {
    return NextResponse.json({ error: "Failed to inspect user role." }, { status: 500 });
  }

  const { data: targetUser, error: targetUserError } = await admin.auth.admin.getUserById(id);
  if (targetUserError || !targetUser.user) {
    return NextResponse.json({ error: "Failed to inspect user account." }, { status: 500 });
  }

  const targetIsSuperAdmin =
    isSuperAdminPhone(targetUser.user.phone) ||
    currentRoles.some((r: import("@/lib/mongodb").MongoRow) => r.role_code === "super_admin");
  if (targetIsSuperAdmin && session.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only a Super Admin can modify a Super Admin account." },
      { status: 403 },
    );
  }

  if (id === session.userId && active === false) {
    return NextResponse.json(
      { error: "You cannot deactivate your own account." },
      { status: 400 },
    );
  }

  if (
    id === session.userId &&
    typeof roleCode === "string" &&
    roleCode !== session.role
  ) {
    return NextResponse.json(
      { error: "You cannot change your own role." },
      { status: 400 },
    );
  }

  if (typeof roleCode === "string") {
    const cleanRole = roleCode.trim();
    if (cleanRole === "super_admin" && session.role !== "super_admin") {
      return NextResponse.json(
        { error: "Only a Super Admin can assign the super_admin role." },
        { status: 403 },
      );
    }

    const { data: roleRow, error: roleError } = await admin
      .from("admin_roles")
      .select("code")
      .eq("code", cleanRole)
      .maybeSingle();

    if (roleError || !roleRow) {
      return NextResponse.json({ error: "Role does not exist." }, { status: 400 });
    }

    const { error: deleteError } = await admin
      .from("admin_user_roles")
      .delete()
      .eq("user_id", id);
    if (deleteError) {
      return NextResponse.json({ error: "Failed to update user role." }, { status: 500 });
    }

    const { error: insertError } = await admin
      .from("admin_user_roles")
      .insert({ user_id: id, role_code: cleanRole });
    if (insertError) {
      return NextResponse.json({ error: "Failed to assign new role." }, { status: 500 });
    }
  }

  const authUpdate: {
    ban_duration?: string;
    user_metadata?: { username: string };
  } = {};

  if (typeof active === "boolean") {
    authUpdate.ban_duration = active ? "none" : "876000h";
  }

  if (typeof username === "string") {
    authUpdate.user_metadata = { username: username.trim() };
  }

  if (Object.keys(authUpdate).length > 0) {
    const { error: authError } = await admin.auth.admin.updateUserById(id, authUpdate);
    if (authError) {
      return NextResponse.json(
        { error: authError.message || "Failed to update user." },
        { status: 400 },
      );
    }
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "user.updated",
    targetUserId: id,
    details: {
      ...(typeof roleCode === "string" ? { roleCode: roleCode.trim() } : {}),
      ...(typeof active === "boolean" ? { active } : {}),
    },
  });

  clearAdminSessionCache();

  return NextResponse.json({ ok: true });
}
