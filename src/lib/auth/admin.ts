import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { DEMO_SESSION, isDemoMode } from "@/lib/demo";
import { extractDisplayMobile, isSuperAdminPhone } from "@/lib/auth/mobile";
import { SUPABASE_COOKIE_NAME } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export type AdminSession = {
  userId: string;
  userName: string;
  mobile: string;
  role: string;
  roleName: string;
  permissions: string[];
};

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Pass `client` when the caller has just signed in with it: the new session
 * lives on that client, and a fresh client would still see the old cookies.
 */
export async function getAdminSession(client?: ServerSupabase): Promise<AdminSession | null> {
  if (isDemoMode()) return DEMO_SESSION;
  return client ? loadAdminSession(client) : getRequestAdminSession();
}

/*
 * Speed: checking a session costs several Supabase round trips. Remember the
 * answer for a short time per login cookie, so moving between pages is quick.
 * A new login/logout changes the cookie, so it never reuses a wrong answer.
 * Role or access changes call clearAdminSessionCache() to apply at once.
 */
const SESSION_TTL_MS = 30_000;
const sessionMemo = new Map<string, { at: number; session: AdminSession | null }>();

export function clearAdminSessionCache() {
  sessionMemo.clear();
}

async function sessionCacheKey() {
  const store = await cookies();
  const token = store
    .getAll()
    .filter((c) => c.name.startsWith(SUPABASE_COOKIE_NAME))
    .map((c) => c.value)
    .join("|");
  return token ? createHash("sha256").update(token).digest("base64url") : null;
}

/** Same answer for every call during one page load, and briefly across page loads. */
const getRequestAdminSession = cache(async (): Promise<AdminSession | null> => {
  const key = await sessionCacheKey();
  if (!key) return null; // not signed in: no need to ask Supabase

  const hit = sessionMemo.get(key);
  if (hit && Date.now() - hit.at < SESSION_TTL_MS) return hit.session;

  const session = await loadAdminSession(await createClient());
  if (sessionMemo.size > 500) sessionMemo.clear();
  sessionMemo.set(key, { at: Date.now(), session });
  return session;
});

async function loadAdminSession(supabase: ServerSupabase): Promise<AdminSession | null> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError?.name === "AuthSessionMissingError") return null;
  if (userError) throw userError;
  if (!user) return null;

  if ("banned_until" in user && user.banned_until) {
    const bannedUntil = new Date(user.banned_until).getTime();
    if (Number.isFinite(bannedUntil) && bannedUntil > Date.now()) {
      return null;
    }
  }

  // This identity is the fixed owner account. Its access is based on the
  // authenticated mobile identity, so future permissions are included too.
  const mobile = extractDisplayMobile(user);
  if (isSuperAdminPhone(user.phone)) {
    const { data: permissions, error } = await supabase
      .from("admin_permissions")
      .select("code");
    if (error) throw error;

    return {
      userId: user.id,
      userName: typeof user.user_metadata?.username === "string"
        ? user.user_metadata.username
        : typeof user.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name
          : "",
      mobile,
      role: "super_admin",
      roleName: "Super Admin",
      permissions: permissions.map(({ code }) => code),
    };
  }

  const { data: assignments, error: assignmentsError } = await supabase
    .from("admin_user_roles")
    .select("role_code")
    .eq("user_id", user.id);
  if (assignmentsError) throw assignmentsError;

  const roleCodes = assignments.map(({ role_code }) => role_code);
  if (!roleCodes.length) return null;

  // These two do not depend on each other: fetch them at the same time.
  const [
    { data: roles, error: rolesError },
    { data: rolePermissions, error: permissionsError },
  ] = await Promise.all([
    supabase.from("admin_roles").select("code, name").in("code", roleCodes),
    supabase.from("admin_role_permissions").select("permission_code").in("role_code", roleCodes),
  ]);
  if (rolesError) throw rolesError;
  if (permissionsError) throw permissionsError;

  const role = roles[0];
  if (!role) return null;

  return {
    userId: user.id,
    userName: typeof user.user_metadata?.username === "string"
      ? user.user_metadata.username
      : typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name
        : "",
    mobile: extractDisplayMobile(user),
    role: role.code,
    roleName: role.name,
    permissions: [
      ...new Set(rolePermissions.map(({ permission_code }) => permission_code)),
    ],
  };
}

export async function hasAdminPermission(
  permission: string,
): Promise<AdminSession | null> {
  const session = await getAdminSession();
  return session?.permissions.includes(permission) ? session : null;
}
