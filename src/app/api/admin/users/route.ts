import { NextResponse } from "next/server";
import { hasAdminPermission, clearAdminSessionCache } from "@/lib/auth/admin";
import { extractDisplayMobile, isSuperAdminEmail, isSuperAdminMobile, mobileToAuthEmail, normalizeMobile } from "@/lib/auth/mobile";
import { createAdminClient, recordAuditLog } from "@/lib/supabase/admin";

function isUserActive(bannedUntil?: string | null) {
  if (!bannedUntil) return true;
  const ts = new Date(bannedUntil).getTime();
  return !Number.isFinite(ts) || ts <= Date.now();
}

export async function GET() {
  const session = await hasAdminPermission("users.read");
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const admin = createAdminClient();
  const [{ data: usersData, error: usersError }, { data: assignments, error: assignError }, { data: roles, error: rolesError }] =
    await Promise.all([
      admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      admin.from("admin_user_roles").select("user_id, role_code"),
      admin.from("admin_roles").select("code, name"),
    ]);

  if (usersError || assignError || rolesError) {
    return NextResponse.json(
      { error: "Failed to load users." },
      { status: 500 },
    );
  }

  const roleNameByCode = new Map(roles.map((r) => [r.code, r.name]));
  const roleByUserId = new Map(assignments.map((a) => [a.user_id, a.role_code]));

  const users = usersData.users.map((u) => {
    const roleCode = isSuperAdminEmail(u.email)
      ? "super_admin"
      : roleByUserId.get(u.id) ?? null;
    return {
      id: u.id,
      email: u.email ?? "",
      mobile: extractDisplayMobile(u),
      fullName:
        typeof u.user_metadata?.full_name === "string"
          ? u.user_metadata.full_name
          : "",
      roleCode,
      roleName: roleCode ? (roleNameByCode.get(roleCode) ?? roleCode) : "Unassigned",
      active: isUserActive((u as { banned_until?: string | null }).banned_until),
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at ?? null,
    };
  });

  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("users.manage");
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

  const { mobile, password, fullName, roleCode } = body as Record<string, unknown>;
  const cleanMobile = typeof mobile === "string" ? normalizeMobile(mobile) : null;

  if (
    !cleanMobile ||
    typeof password !== "string" ||
    password.length === 0 ||
    typeof roleCode !== "string" ||
    !roleCode.trim()
  ) {
    return NextResponse.json(
      { error: "Provide a valid mobile number, password, and role." },
      { status: 400 },
    );
  }

  if (isSuperAdminMobile(cleanMobile)) {
    return NextResponse.json(
      { error: "This mobile number is reserved for the Super Admin account." },
      { status: 409 },
    );
  }

  const cleanEmail = mobileToAuthEmail(cleanMobile);
  const cleanRole = roleCode.trim();
  const cleanName = typeof fullName === "string" ? fullName.trim() : "";

  if (cleanRole === "super_admin" && session.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only a Super Admin can assign the super_admin role." },
      { status: 403 },
    );
  }

  const admin = createAdminClient();
  const { data: roleRow, error: roleError } = await admin
    .from("admin_roles")
    .select("code")
    .eq("code", cleanRole)
    .maybeSingle();

  if (roleError || !roleRow) {
    return NextResponse.json({ error: "Selected role does not exist." }, { status: 400 });
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: cleanEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: cleanName, mobile: cleanMobile },
  });

  if (createError || !created.user) {
    return NextResponse.json(
      { error: createError?.message ?? "Could not create user." },
      { status: 400 },
    );
  }

  const { error: assignError } = await admin.from("admin_user_roles").insert({
    user_id: created.user.id,
    role_code: cleanRole,
  });

  if (assignError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json(
      { error: "Failed to assign role to user." },
      { status: 500 },
    );
  }

  await recordAuditLog({
    actorId: session.userId,
    action: "user.created",
    targetUserId: created.user.id,
    details: { email: cleanEmail, roleCode: cleanRole },
  });

  clearAdminSessionCache();

  return NextResponse.json({ ok: true, id: created.user.id }, { status: 201 });
}
