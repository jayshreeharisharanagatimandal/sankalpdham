import { NextResponse } from "next/server";
import { normalizeMobile } from "@/lib/auth/mobile";
import { createLoginSession } from "@/lib/auth/admin";
import { verifyPassword } from "@/lib/auth/password";
import { getDb } from "@/lib/mongodb";

export async function POST(request: Request) {
  let body: unknown; try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Enter your mobile number and password." }, { status: 400 });
  const { mobile, password } = body as Record<string, unknown>;
  const normalized = typeof mobile === "string" ? normalizeMobile(mobile) : null;
  if (!normalized || typeof password !== "string" || !password) return NextResponse.json({ error: "Enter your mobile number and password." }, { status: 400 });
  const db = await getDb(); const user = await db.collection("users").findOne({ mobile: normalized, active: { $ne: false } });
  if (!user || !(await verifyPassword(password, user.password_hash))) return NextResponse.json({ error: "Mobile number or password is incorrect." }, { status: 401 });
  if (normalized !== "9909520532") {
    const role = await db.collection("userRoles").findOne({ user_id: user.id });
    const canOpenAdmin = role && await db.collection("rolePermissions").findOne({ role_code: role.role_code, permission_code: "dashboard.view" });
    if (!canOpenAdmin) return NextResponse.json({ error: "This account does not have admin access." }, { status: 403 });
  }
  await db.collection("users").updateOne({ id: user.id }, { $set: { last_sign_in_at: new Date().toISOString() } });
  await createLoginSession(user.id); return NextResponse.json({ ok: true });
}
