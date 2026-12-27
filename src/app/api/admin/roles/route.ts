import { NextResponse } from "next/server";
import { cleanText, forbidden, invalidBody, jsonError, readJson } from "@/lib/api";
import { getAdminSession, getSuperAdminSession } from "@/lib/auth/admin";
import { createDatabaseClient, recordAuditLog, type MongoRow } from "@/lib/mongodb";

const ROLE_CODE_RE = /^[a-z][a-z0-9_]{1,40}$/;

export async function GET() {
  const session = await getAdminSession();
  if (!session?.permissions.some((code) => code === "users.read" || code === "roles.manage")) return forbidden();

  const admin = createDatabaseClient();
  const [roles, permissions, rolePermissions, userRoles] = await Promise.all([
    admin.from("admin_roles").select("code, name, description").order("code"),
    admin.from("admin_permissions").select("code, description").order("code"),
    admin.from("admin_role_permissions").select("role_code, permission_code"),
    admin.from("admin_user_roles").select("role_code"),
  ]);
  if (roles.error || permissions.error || rolePermissions.error || userRoles.error) return jsonError("Failed to load roles.", 500);

  const permsByRole = new Map<string, string[]>();
  for (const { role_code, permission_code } of rolePermissions.data) {
    permsByRole.set(role_code, [...(permsByRole.get(role_code) ?? []), permission_code]);
  }
  const userCountByRole = new Map<string, number>();
  for (const { role_code } of userRoles.data) {
    userCountByRole.set(role_code, (userCountByRole.get(role_code) ?? 0) + 1);
  }

  return NextResponse.json({
    roles: roles.data.map((role: MongoRow) => ({
      ...role,
      permissions: permsByRole.get(role.code) ?? [],
      userCount: userCountByRole.get(role.code) ?? 0,
    })),
    permissions: permissions.data,
  });
}

export async function POST(request: Request) {
  const session = await getSuperAdminSession();
  if (!session) return forbidden();

  const body = await readJson(request);
  if (!body) return invalidBody();
  const code = cleanText(body.code);
  const name = cleanText(body.name);
  if (!ROLE_CODE_RE.test(code) || !name) {
    return jsonError("Role code must be lowercase letters, numbers, or underscores (2-41 chars), and name is required.", 400);
  }
  const requested = Array.isArray(body.permissions) ? body.permissions.filter((p) => typeof p === "string") : [];

  const admin = createDatabaseClient();
  const { data: existing } = await admin.from("admin_roles").select("code").eq("code", code).maybeSingle();
  if (existing) return jsonError(`Role "${code}" already exists.`, 409);

  const { error } = await admin.from("admin_roles").insert({ code, name, description: cleanText(body.description) });
  if (error) return jsonError("Failed to create role.", 500);

  if (requested.length) {
    const { data: valid } = await admin.from("admin_permissions").select("code").in("code", requested);
    if (valid?.length) {
      await admin.from("admin_role_permissions").insert(valid.map((p: MongoRow) => ({ role_code: code, permission_code: p.code })));
    }
  }

  await recordAuditLog({ actorId: session.userId, action: "role.created", details: { code, name } });
  return NextResponse.json({ ok: true, code }, { status: 201 });
}
