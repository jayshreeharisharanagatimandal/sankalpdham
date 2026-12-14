import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "@/lib/mongodb";
import { extractDisplayMobile, isSuperAdminMobile } from "@/lib/auth/mobile";

export type AdminSession = { userId: string; userName: string; mobile: string; role: string; roleName: string; permissions: string[] };
export const SESSION_COOKIE = "sankalpdham_session";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function createLoginSession(userId: string) {
  const token = randomBytes(32).toString("base64url"); const db = await getDb();
  await db.collection("sessions").insertOne({ token_hash: hash(token), user_id: userId, expires_at: new Date(Date.now() + 30 * 86400000) });
  const store = await cookies(); store.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 86400 });
}
export async function destroyLoginSession() {
  const store = await cookies(); const token = store.get(SESSION_COOKIE)?.value;
  if (token) { const db = await getDb(); await db.collection("sessions").deleteOne({ token_hash: hash(token) }); }
  store.delete(SESSION_COOKIE);
}
export function clearAdminSessionCache() {}
export async function getAdminSession(): Promise<AdminSession | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value; if (!token) return null;
  const db = await getDb(); const login = await db.collection("sessions").findOne({ token_hash: hash(token), expires_at: { $gt: new Date() } });
  if (!login) return null;
  const user = await db.collection("users").findOne({ id: login.user_id, active: { $ne: false } }); if (!user) return null;
  const mobile = extractDisplayMobile({ phone: user.mobile });
  if (isSuperAdminMobile(mobile)) {
    const permissions = await db.collection("permissions").find({}, { projection: { code: 1 } }).toArray();
    return { userId: user.id, userName: user.username || "Super Admin", mobile, role: "super_admin", roleName: "Super Admin", permissions: permissions.map((p) => p.code) };
  }
  const assignment = await db.collection("userRoles").findOne({ user_id: user.id }); if (!assignment) return null;
  const role = await db.collection("roles").findOne({ code: assignment.role_code }); if (!role) return null;
  const links = await db.collection("rolePermissions").find({ role_code: assignment.role_code }).toArray();
  const permissions = new Set<string>(links.map((link) => link.permission_code));
  if (permissions.has("donations.view_all")) permissions.add("donations.view");
  if (permissions.has("expenses.view_all")) permissions.add("expenses.view");
  return { userId: user.id, userName: user.username || "", mobile, role: role.code, roleName: role.name, permissions: [...permissions] };
}
export async function getSuperAdminSession(): Promise<AdminSession | null> {
  const session = await getAdminSession();
  return session?.role === "super_admin" ? session : null;
}
export async function hasAdminPermission(permission: string) { const session = await getAdminSession(); return session?.permissions.includes(permission) ? session : null; }
