import { NextResponse } from "next/server";
import { getAdminSession, hasAdminPermission, clearAdminSessionCache } from "@/lib/auth/admin";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

const ROLE_CODE_RE = /^[a-z][a-z0-9_]{1,40}$/;

export async function GET() {
  const session = await getAdminSession();
  if (
    !session ||
    (!session.permissions.includes("users.read") &&
      !session.permissions.includes("roles.manage"))
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const admin = createDatabaseClient();
  const [
    { data: roles, error: rolesError },
    { data: permissions, error: permsError },
    { data: rolePermissions, error: rpError },
    { data: userRoles, error: urError },
  ] = await Promise.all([
    admin.from("admin_roles").select("code, name, description").order("code"),
    admin.from("admin_permissions").select("code, description").order("code"),
    admin.from("admin_role_permissions").select("role_code, permission_code"),
    admin.from("admin_user_roles").select("role_code"),
  ]);

  if (rolesError || permsError || rpError || urError) {
    return NextResponse.json({ error: "Failed to load roles." }, { status: 500 });
  }

  const permsByRole = new Map<string, string[]>();
  for (const row of rolePermissions) {
    const list = permsByRole.get(row.role_code) ?? [];
    list.push(row.permission_code);
    permsByRole.set(row.role_code, list);
  }

  const userCountByRole = new Map<string, number>();
  for (const row of userRoles) {
    userCountByRole.set(
      row.role_code,
      (userCountByRole.get(row.role_code) ?? 0) + 1,
    );
  }

  return NextResponse.json({
    roles: roles.map((r: import("@/lib/mongodb").MongoRow) => ({
      ...r,
      permissions: permsByRole.get(r.code) ?? [],
      userCount: userCountByRole.get(r.code) ?? 0,
    })),
    permissions,
  });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("roles.manage");
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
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

  const { code, name, description, permissions } = body as Record<
    string,
    unknown
  >;

  if (
    typeof code !== "string" ||
    !ROLE_CODE_RE.test(code.trim()) ||
    typeof name !== "string" ||
    !name.trim()
  ) {
    return NextResponse.json(
      {
        error:
          "Role code must be lowercase letters, numbers, or underscores (2-41 chars), and name is required.",
      },
      { status: 400 },
    );
  }

  const cleanCode = code.trim();
  const cleanName = name.trim();
  const cleanDesc = typeof description === "string" ? description.trim() : "";
  const initialPerms = Array.isArray(permissions)
    ? [...new Set(permissions.filter((p): p is string => typeof p === "string"))]
    : [];

  const admin = createDatabaseClient();
  const { data: existing } = await admin
    .from("admin_roles")
    .select("code")
    .eq("code", cleanCode)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { error: `Role "${cleanCode}" already exists.` },
      { status: 409 },
    );
  }

  const { error: insertError } = await admin.from("admin_roles").insert({
    code: cleanCode,
    name: cleanName,
    description: cleanDesc,
  });

  if (insertError) {
    return NextResponse.json(
      { error: "Failed to create role." },
      { status: 500 },
    );
  }

  if (initialPerms.length > 0) {
    const { data: validPerms } = await admin
      .from("admin_permissions")
      .select("code")
      .in("code", initialPerms);
    const validCodes = (validPerms ?? []).map((p: import("@/lib/mongodb").MongoRow) => p.code);
    if (validCodes.length > 0) {
      await admin.from("admin_role_permissions").insert(
        validCodes.map((permission_code: string) => ({
          role_code: cleanCode,
          permission_code,
        })),
      );
    }
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "role.created",
    details: { code: cleanCode, name: cleanName },
  });

  clearAdminSessionCache();

  return NextResponse.json({ ok: true, code: cleanCode }, { status: 201 });
}
