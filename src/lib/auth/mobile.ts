export const SUPER_ADMIN_MOBILE = "9909520532";

export function isSuperAdminMobile(input: string): boolean {
  return normalizeMobile(input) === SUPER_ADMIN_MOBILE;
}

export function isSuperAdminPhone(phone: string | null | undefined): boolean {
  return typeof phone === "string" && isSuperAdminMobile(phone);
}

/**
 * Normalizes a mobile number string to digits (strips spaces, +, -, parentheses).
 * Normalizes 11-digit "0XXXXXXXXXX" and 12-digit "91XXXXXXXXXX" Indian numbers to 10 digits.
 * Returns null if the resulting digit count is outside 7..15.
 */
export function normalizeMobile(input: string): string | null {
  const digits = input.replace(/[^\d]/g, "");
  if (!digits) return null;

  let normalized = digits;
  if (normalized.length === 12 && normalized.startsWith("91")) {
    normalized = normalized.slice(2);
  } else if (normalized.length === 11 && normalized.startsWith("0")) {
    normalized = normalized.slice(1);
  }

  if (normalized.length < 7 || normalized.length > 15) {
    return null;
  }
  return normalized;
}

export function mobileToAuthPhone(input: string): string | null {
  const mobile = normalizeMobile(input);
  if (!mobile || mobile.length < 10) return null;
  return mobile.length === 10 ? `+91${mobile}` : `+${mobile}`;
}

export function extractDisplayMobile(user: {
  phone?: string | null;
  user_metadata?: Record<string, unknown>;
}): string {
  const phone = user.phone ?? "";
  if (phone) return normalizeMobile(phone) ?? phone;
  const metaMobile = user.user_metadata?.mobile;
  return typeof metaMobile === "string" ? metaMobile.trim() : "";
}
