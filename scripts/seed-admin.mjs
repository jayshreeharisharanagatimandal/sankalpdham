import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const rawMobile = process.env.ADMIN_MOBILE?.trim() || "9909520532";
const contactEmail = process.env.ADMIN_CONTACT_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const username = process.env.ADMIN_USERNAME?.trim() || "Super Admin";
const shouldReset = process.argv.includes("--reset");
const resetAll = process.argv.includes("--all");

if (password && password.length < 6) {
  throw new Error("ADMIN_PASSWORD must be at least 6 characters for Supabase Auth.");
}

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
const authPhone = cleanMobile
  ? cleanMobile.length === 10
    ? `+91${cleanMobile}`
    : `+${cleanMobile}`
  : null;

if (!supabaseUrl || !secretKey || !cleanMobile || !authPhone) {
  throw new Error(
    "Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, and a valid ADMIN_MOBILE before seeding.",
  );
}

const supabase = createClient(supabaseUrl, secretKey, {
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
    const userMobile = normalizeMobile(user.phone ?? user.user_metadata?.mobile ?? "");
    const isTarget =
      resetAll ||
      userMobile === cleanMobile ||
      superAdminIds.has(user.id);

    if (isTarget) {
      await supabase.from("admin_user_roles").delete().eq("user_id", user.id);
      const { error: delErr } = await supabase.auth.admin.deleteUser(user.id);
      if (delErr) throw delErr;
      console.log(`Deleted existing user: ${user.phone ?? user.id}`);
    }
  }
}

let adminUser = shouldReset
  ? null
  : existingUsers.find((user) =>
      normalizeMobile(user.phone ?? user.user_metadata?.mobile ?? "") === cleanMobile,
    ) ?? null;

const userMetadata = {
  username,
  mobile: cleanMobile,
  ...(contactEmail ? { contact_email: contactEmail } : {}),
};

if (!adminUser) {
  if (!password) {
    throw new Error("ADMIN_PASSWORD is required when creating the initial admin account.");
  }

  const { data, error } = await supabase.auth.admin.createUser({
    phone: authPhone,
    password,
    phone_confirm: true,
    user_metadata: userMetadata,
  });
  if (error) throw error;
  adminUser = data.user;
  console.log(`Created admin user: ${cleanMobile}`);
} else {
  const needsPhoneMigration = userMobileFor(adminUser) !== cleanMobile;
  const { error: updateError } = await supabase.auth.admin.updateUserById(
    adminUser.id,
    {
      ...(password ? { password } : {}),
      ...(needsPhoneMigration ? { phone: authPhone, phone_confirm: true } : {}),
      user_metadata: { ...adminUser.user_metadata, ...userMetadata },
    },
  );
  if (updateError) throw updateError;
  console.log(`Updated phone account for: ${cleanMobile}`);
}

const { error } = await supabase
  .from("admin_user_roles")
  .upsert(
    { user_id: adminUser.id, role_code: "super_admin" },
    { onConflict: "user_id,role_code" },
  );

if (error) throw error;

console.log(`Super admin role assigned to ${cleanMobile}.`);

function userMobileFor(user) {
  return normalizeMobile(user.phone ?? user.user_metadata?.mobile ?? "");
}
