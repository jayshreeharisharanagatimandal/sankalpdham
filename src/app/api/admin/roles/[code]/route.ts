import { NextResponse } from "next/server";
import { forbidden, invalidBody, jsonError, readJson } from "@/lib/api";
import { getSuperAdminSession } from "@/lib/auth/admin";
import { createDatabaseClient, recordAuditLog, type MongoRow } from "@/lib/mongodb";

type Context = { params: Promise<{ code: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await getSuperAdminSession();
  if (!session) return forbidden();

  const { code } = await context.params;
  if (code === "super_admin") return jsonError("Super Admin always has all permissions and cannot be modified.", 400);

  const body = await readJson(request);
  if (!body) return invalidBody();
  if (!Array.isArray(body.permissions) || !body.permissions.every((p): p is string => typeof p === "string")) {
    return jsonError("Provide an array of permission codes.", 400);
  }
  const requested = [...new Set<string>(body.permissions)];

  const admin = createDatabaseClient();
  const [{ data: role }, { data: known }] = await Promise.all([
    admin.from("admin_roles").select("code").eq("code", code).maybeSingle(),
    admin.from("admin_permissions").select("code"),
  ]);
  if (!role) return jsonError("Role not found.", 404);

  const knownCodes = new Set((known ?? []).map((p: MongoRow) => p.code));
  const unknown = requested.find((p) => !knownCodes.has(p));
  if (unknown !== undefined) return jsonError(`Unknown permission: ${unknown}`, 400);

  const { error: deleteError } = await admin.from("admin_role_permissions").delete().eq("role_code", code);
  if (deleteError) return jsonError("Failed to update role permissions.", 500);
  if (requested.length) {
    const { error } = await admin
      .from("admin_role_permissions")
      .insert(requested.map((permission_code) => ({ role_code: code, permission_code })));
    if (error) return jsonError("Failed to save role permissions.", 500);
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "role.permissions_updated",
    details: { roleCode: code, permissions: requested },
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: Context) {
  const session = await getSuperAdminSession();
  if (!session) return forbidden();

  const { code } = await context.params;
  if (code === "super_admin") return jsonError("The super_admin role cannot be deleted.", 400);

  const admin = createDatabaseClient();
  const { data: assigned, error: assignError } = await admin.from("admin_user_roles").select("user_id").eq("role_code", code).limit(1);
  if (assignError) return jsonError("Failed to check role assignments.", 500);
  if (assigned.length) return jsonError("Reassign all users from this role before deleting it.", 400);

  const { error } = await admin.from("admin_roles").delete().eq("code", code);
  if (error) return jsonError("Failed to delete role.", 500);

  await recordAuditLog({ actorId: session.userId, action: "role.deleted", details: { roleCode: code } });
  return NextResponse.json({ ok: true });
}
