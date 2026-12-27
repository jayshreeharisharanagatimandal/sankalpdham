import { NextResponse } from "next/server";
import { cleanText, forbidden, invalidBody, jsonError, readJson } from "@/lib/api";
import { hasAdminPermission } from "@/lib/auth/admin";
import { isSuperAdminMobile, normalizeMobile } from "@/lib/auth/mobile";
import { createDatabaseClient, recordAuditLog, type MongoRow } from "@/lib/mongodb";
import { createUser, deleteUser, listUsers } from "@/lib/users";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  const session = await hasAdminPermission("users.read");
  if (!session) return forbidden();

  const admin = createDatabaseClient();
  const [users, assignments, roles] = await Promise.all([
    listUsers(),
    admin.from("admin_user_roles").select("user_id, role_code"),
    admin.from("admin_roles").select("code, name"),
  ]);
  if (assignments.error || roles.error) return jsonError("Failed to load users.", 500);

  const roleNameByCode = new Map<string, string>(roles.data.map((r: MongoRow) => [r.code, r.name]));
  const roleByUserId = new Map<string, string>(assignments.data.map((a: MongoRow) => [a.user_id, a.role_code]));

  return NextResponse.json({
    users: users.map((user) => {
      const roleCode = isSuperAdminMobile(user.mobile) ? "super_admin" : roleByUserId.get(user.id) ?? null;
      return {
        id: user.id,
        email: user.contact_email ?? "",
        mobile: user.mobile,
        username: user.username ?? "",
        roleCode,
        roleName: roleCode ? roleNameByCode.get(roleCode) ?? roleCode : "Unassigned",
        active: user.active !== false,
        createdAt: user.created_at,
        lastSignInAt: user.last_sign_in_at ?? null,
      };
    }),
  });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("users.manage");
  if (!session) return forbidden();

  const body = await readJson(request);
  if (!body) return invalidBody();
  const mobile = typeof body.mobile === "string" ? normalizeMobile(body.mobile) : null;
  const password = body.password;
  const username = cleanText(body.username);
  const email = cleanText(body.email);
  const roleCode = cleanText(body.roleCode);

  if (
    !mobile ||
    typeof password !== "string" || password.length < 6 ||
    !username || username.length > 120 ||
    (email && !EMAIL_RE.test(email)) ||
    !roleCode
  ) {
    return jsonError("Enter a username, valid mobile number, password of at least 6 characters, and role. Email is optional.", 400);
  }
  if (isSuperAdminMobile(mobile)) return jsonError("This mobile number is reserved for the Super Admin account.", 409);
  if (mobile.length < 10) return jsonError("Provide a valid mobile number.", 400);
  if (roleCode === "super_admin" && session.role !== "super_admin") {
    return jsonError("Only a Super Admin can assign the super_admin role.", 403);
  }

  const admin = createDatabaseClient();
  const { data: role } = await admin.from("admin_roles").select("code").eq("code", roleCode).maybeSingle();
  if (!role) return jsonError("Selected role does not exist.", 400);

  let id: string;
  try {
    id = await createUser({ mobile, password, username, email });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not create user.", 400);
  }

  const { error: assignError } = await admin.from("admin_user_roles").insert({ user_id: id, role_code: roleCode });
  if (assignError) {
    await deleteUser(id);
    return jsonError("Failed to assign role to user.", 500);
  }

  await recordAuditLog({ actorId: session.userId, action: "user.created", targetUserId: id, details: { username, roleCode } });
  return NextResponse.json({ ok: true, id }, { status: 201 });
}
