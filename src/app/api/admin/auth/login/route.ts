import { NextResponse } from "next/server";
import { jsonError, readJson } from "@/lib/api";
import { createLoginSession } from "@/lib/auth/admin";
import { isSuperAdminMobile, normalizeMobile } from "@/lib/auth/mobile";
import { verifyPassword } from "@/lib/auth/password";
import { getDb } from "@/lib/mongodb";

export async function POST(request: Request) {
  const body = await readJson(request);
  const mobile = typeof body?.mobile === "string" ? normalizeMobile(body.mobile) : null;
  const password = body?.password;
  if (!mobile || typeof password !== "string" || !password) return jsonError("Enter your mobile number and password.", 400);

  const db = await getDb();
  const user = await db.collection("users").findOne({ mobile, active: { $ne: false } });
  if (!user || !(await verifyPassword(password, user.password_hash))) return jsonError("Mobile number or password is incorrect.", 401);

  if (!isSuperAdminMobile(mobile)) {
    const role = await db.collection("userRoles").findOne({ user_id: user.id });
    const canOpenAdmin = role && await db.collection("rolePermissions").findOne({ role_code: role.role_code, permission_code: "dashboard.view" });
    if (!canOpenAdmin) return jsonError("This account does not have admin access.", 403);
  }

  await db.collection("users").updateOne({ id: user.id }, { $set: { last_sign_in_at: new Date().toISOString() } });
  await createLoginSession(user.id);
  return NextResponse.json({ ok: true });
}
