import { cache } from "react";
import { DEMO_SESSION, isDemoMode } from "@/lib/demo";
import { createClient } from "@/lib/supabase/server";

export type AdminSession = {
  userId: string;
  email: string;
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

/** Same answer for every call during one page load, so it is only fetched once. */
const getRequestAdminSession = cache(async () => loadAdminSession(await createClient()));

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
    email: user.email ?? "",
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
