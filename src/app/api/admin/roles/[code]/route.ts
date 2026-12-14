import { NextResponse } from "next/server";
import { hasAdminPermission, clearAdminSessionCache } from "@/lib/auth/admin";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

const PROTECTED_SUPER_ADMIN_PERMISSIONS = [
  "dashboard.view",
  "users.read",
  "users.manage",
  "roles.manage",
];

export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  const session = await hasAdminPermission("roles.manage");
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { code } = await context.params;
  if (code === "super_admin") {
    return NextResponse.json(
      { error: "Super Admin always has all permissions and cannot be modified." },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("permissions" in body) ||
    !Array.isArray(body.permissions) ||
    !body.permissions.every((p) => typeof p === "string")
  ) {
    return NextResponse.json(
      { error: "Provide an array of permission codes." },
      { status: 400 },
    );
  }

  const requestedPermissions = [...new Set(body.permissions as string[])];

  if (code === "super_admin") {
    for (const required of PROTECTED_SUPER_ADMIN_PERMISSIONS) {
      if (!requestedPermissions.includes(required)) {
        return NextResponse.json(
          { error: `Cannot remove protected permission "${required}" from super_admin.` },
          { status: 400 },
        );
      }
    }
  }

  const admin = createDatabaseClient();
  const [{ data: roleRow }, { data: validPerms }] = await Promise.all([
    admin.from("admin_roles").select("code").eq("code", code).maybeSingle(),
    admin.from("admin_permissions").select("code"),
  ]);

  if (!roleRow) {
    return NextResponse.json({ error: "Role not found." }, { status: 404 });
  }

  const validSet = new Set((validPerms ?? []).map((p: import("@/lib/mongodb").MongoRow) => p.code));
  for (const perm of requestedPermissions) {
    if (!validSet.has(perm)) {
      return NextResponse.json(
        { error: `Unknown permission: ${perm}` },
        { status: 400 },
      );
    }
  }

  const { error: deleteError } = await admin
    .from("admin_role_permissions")
    .delete()
    .eq("role_code", code);

  if (deleteError) {
    return NextResponse.json(
      { error: "Failed to update role permissions." },
      { status: 500 },
    );
  }

  if (requestedPermissions.length > 0) {
    const { error: insertError } = await admin
      .from("admin_role_permissions")
      .insert(
        requestedPermissions.map((permission_code: string) => ({
          role_code: code,
          permission_code,
        })),
      );
    if (insertError) {
      return NextResponse.json(
        { error: "Failed to save role permissions." },
        { status: 500 },
      );
    }
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "role.permissions_updated",
    details: { roleCode: code, permissions: requestedPermissions },
  });

  clearAdminSessionCache();

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ code: string }> },
) {
  const session = await hasAdminPermission("roles.manage");
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { code } = await context.params;
  if (code === "super_admin") {
    return NextResponse.json(
      { error: "The super_admin role cannot be deleted." },
      { status: 400 },
    );
  }

  const admin = createDatabaseClient();
  const { data: assignedUsers, error: assignError } = await admin
    .from("admin_user_roles")
    .select("user_id")
    .eq("role_code", code)
    .limit(1);

  if (assignError) {
    return NextResponse.json(
      { error: "Failed to check role assignments." },
      { status: 500 },
    );
  }

  if (assignedUsers && assignedUsers.length > 0) {
    return NextResponse.json(
      { error: "Reassign all users from this role before deleting it." },
      { status: 400 },
    );
  }

  const { error: deleteError } = await admin
    .from("admin_roles")
    .delete()
    .eq("code", code);

  if (deleteError) {
    return NextResponse.json(
      { error: "Failed to delete role." },
      { status: 500 },
    );
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "role.deleted",
    details: { roleCode: code },
  });

  clearAdminSessionCache();

  return NextResponse.json({ ok: true });
}
