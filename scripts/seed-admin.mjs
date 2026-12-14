import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const rawMobile = process.env.ADMIN_MOBILE?.trim() || "9909520532";
const rawEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const fullName = process.env.ADMIN_NAME?.trim() || "Super Admin";
const shouldReset = process.argv.includes("--reset");
const resetAll = process.argv.includes("--all");

function normalizeMobile(input) {
  const digits = input.replace(/[^\d]/g, "");
  if (!digits) return null;
  let normalized = digits;
  if (normalized.length === 12 && normalized.startsWith("91")) {
    normalized = normalized.slice(2);
  } else if (normalized.length === 11 && normalized.startsWith("0")) {
    normalized = normalized.slice(1);
  }
  return normalized.length >= 7 && normalized.length <= 15 ? normalized : null;
}

const cleanMobile = rawMobile ? normalizeMobile(rawMobile) : null;
const email = cleanMobile ? `${cleanMobile}@mobile.sankalpdham.local` : rawEmail;

if (!supabaseUrl || !serviceRoleKey || !email) {
  throw new Error(
    "Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and ADMIN_MOBILE (or ADMIN_EMAIL) before seeding.",
  );
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function listAllUsers() {
  const all = [];
  let page = 1;
  const perPage = 1000;
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    all.push(...data.users);
    if (data.users.length < perPage) break;
    page += 1;
  }
  return all;
}

const existingUsers = await listAllUsers();

if (shouldReset) {
  const { data: superRoles } = await supabase
    .from("admin_user_roles")
    .select("user_id")
    .eq("role_code", "super_admin");
  const superAdminIds = new Set((superRoles ?? []).map((r) => r.user_id));

  for (const user of existingUsers) {
    const userEmail = user.email?.toLowerCase() ?? "";
    const isTarget =
      resetAll ||
      userEmail === email ||
      superAdminIds.has(user.id) ||
      userEmail === "admin@gmail.com" ||
      userEmail === "admin@sankalpdham.local";

    if (isTarget) {
      await supabase.from("admin_user_roles").delete().eq("user_id", user.id);
      const { error: delErr } = await supabase.auth.admin.deleteUser(user.id);
      if (delErr) throw delErr;
      console.log(`Deleted existing user: ${user.email ?? user.id}`);
    }
  }
}

let adminUser = shouldReset
  ? null
  : existingUsers.find((user) => user.email?.toLowerCase() === email) ?? null;

const metadata = cleanMobile ? { full_name: fullName, mobile: cleanMobile } : { full_name: fullName };

if (!adminUser) {
  if (!password) {
    throw new Error("ADMIN_PASSWORD is required when creating the initial admin account.");
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: metadata,
  });
  if (error) throw error;
  adminUser = data.user;
  console.log(`Created admin user: ${cleanMobile ?? email}`);
} else if (password) {
  const { error: updateError } = await supabase.auth.admin.updateUserById(
    adminUser.id,
    { password, email_confirm: true, user_metadata: metadata },
  );
  if (updateError) throw updateError;
  console.log(`Updated password for: ${cleanMobile ?? email}`);
}

const { error } = await supabase
  .from("admin_user_roles")
  .upsert(
    { user_id: adminUser.id, role_code: "super_admin" },
    { onConflict: "user_id,role_code" },
  );

if (error) throw error;

console.log(`Super admin role assigned to ${cleanMobile ?? email}.`);
