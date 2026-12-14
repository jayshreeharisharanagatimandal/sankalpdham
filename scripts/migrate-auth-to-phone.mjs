import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !secretKey) {
  throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY before migrating users.");
}

const supabase = createClient(supabaseUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function normalizeMobile(input) {
  const digits = input.replace(/[^\d]/g, "");
  if (!digits) return null;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

function toAuthPhone(mobile) {
  return mobile.length === 10 ? `+91${mobile}` : `+${mobile}`;
}

async function listAllUsers() {
  const users = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}

const users = await listAllUsers();
const ownerByPhone = new Map();
for (const user of users) {
  if (!user.phone) continue;
  const mobile = normalizeMobile(user.phone);
  if (mobile) ownerByPhone.set(toAuthPhone(mobile), user.id);
}

const migrations = [];
for (const user of users) {
  const rawMobile = typeof user.user_metadata?.mobile === "string"
    ? user.user_metadata.mobile
    : user.phone ?? "";
  const mobile = normalizeMobile(rawMobile);
  if (!mobile) continue;

  const phone = toAuthPhone(mobile);
  const conflictingUser = ownerByPhone.get(phone);
  if (conflictingUser && conflictingUser !== user.id) {
    throw new Error(`Phone number ${mobile} is assigned to more than one Auth user.`);
  }
  ownerByPhone.set(phone, user.id);

  if (user.phone === phone && typeof user.user_metadata?.username === "string") continue;

  const { full_name: legacyName, ...metadata } = user.user_metadata ?? {};
  const username = typeof metadata.username === "string"
    ? metadata.username
    : typeof legacyName === "string"
      ? legacyName
      : "";
  migrations.push({ user, phone, user_metadata: { ...metadata, mobile, ...(username ? { username } : {}) } });
}

for (const item of migrations) {
  const { error } = await supabase.auth.admin.updateUserById(item.user.id, {
    phone: item.phone,
    phone_confirm: true,
    user_metadata: item.user_metadata,
  });
  if (error) throw new Error(`Could not migrate ${item.phone}: ${error.message}`);
}

console.log(`Migrated ${migrations.length} account(s) to phone sign-in.`);
