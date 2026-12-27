import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { isSuperAdminMobile } from "@/lib/auth/mobile";
import { getDb } from "@/lib/mongodb";

export type AdminSession = { userId: string; userName: string; mobile: string; role: string; roleName: string; permissions: string[] };

const SESSION_COOKIE = "sankalpdham_session";
const SESSION_SECONDS = 30 * 86400;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function createLoginSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const db = await getDb();
  await db.collection("sessions").insertOne({ token_hash: hash(token), user_id: userId, expires_at: new Date(Date.now() + SESSION_SECONDS * 1000) });
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_SECONDS });
}

export async function destroyLoginSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await (await getDb()).collection("sessions").deleteOne({ token_hash: hash(token) });
  store.delete(SESSION_COOKIE);
}

/** Who is signed in. Cached per page render, so the layout and the page share one lookup. */
export const getAdminSession = cache(async (): Promise<AdminSession | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  // Session, user and role assignment in one database round trip.
  const db = await getDb();
  const [user] = await db.collection("sessions").aggregate([
    { $match: { token_hash: hash(token), expires_at: { $gt: new Date() } } },
    { $lookup: { from: "users", localField: "user_id", foreignField: "id", as: "user" } },
    { $replaceRoot: { newRoot: { $ifNull: [{ $first: "$user" }, {}] } } },
    { $match: { id: { $exists: true }, active: { $ne: false } } },
    { $lookup: { from: "userRoles", localField: "id", foreignField: "user_id", as: "assignments" } },
    { $project: { id: 1, username: 1, mobile: 1, role_code: { $first: "$assignments.role_code" } } },
  ]).toArray();
  if (!user) return null;

  const mobile: string = user.mobile ?? "";
  if (isSuperAdminMobile(mobile)) {
    const permissions = await db.collection("permissions").distinct("code");
    return { userId: user.id, userName: user.username || "Super Admin", mobile, role: "super_admin", roleName: "Super Admin", permissions };
  }

  if (!user.role_code) return null;
  const [role, codes] = await Promise.all([
    db.collection("roles").findOne({ code: user.role_code }),
    db.collection("rolePermissions").distinct("permission_code", { role_code: user.role_code }),
  ]);
  if (!role) return null;

  const permissions = new Set<string>(codes);
  if (permissions.has("donations.view_all")) permissions.add("donations.view");
  if (permissions.has("expenses.view_all")) permissions.add("expenses.view");
  return { userId: user.id, userName: user.username || "", mobile, role: role.code, roleName: role.name, permissions: [...permissions] };
});

export async function getSuperAdminSession(): Promise<AdminSession | null> {
  const session = await getAdminSession();
  return session?.role === "super_admin" ? session : null;
}

export async function hasAdminPermission(permission: string): Promise<AdminSession | null> {
  const session = await getAdminSession();
  return session?.permissions.includes(permission) ? session : null;
}
