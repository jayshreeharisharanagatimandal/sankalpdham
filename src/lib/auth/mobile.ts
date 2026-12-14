const MOBILE_AUTH_DOMAIN = "@mobile.sankalpdham.local";
export const SUPER_ADMIN_MOBILE = "9909520532";

export function isSuperAdminMobile(input: string): boolean {
  return normalizeMobile(input) === SUPER_ADMIN_MOBILE;
}

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  return email?.toLowerCase() === mobileToAuthEmail(SUPER_ADMIN_MOBILE);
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

export function mobileToAuthEmail(mobileDigits: string): string {
  return `${mobileDigits}${MOBILE_AUTH_DOMAIN}`;
}

export function extractDisplayMobile(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): string {
  const metaMobile = user.user_metadata?.mobile;
  if (typeof metaMobile === "string" && metaMobile.trim()) {
    return metaMobile.trim();
  }
  const email = user.email ?? "";
  if (email.endsWith(MOBILE_AUTH_DOMAIN)) {
    return email.slice(0, -MOBILE_AUTH_DOMAIN.length);
  }
  return email;
}
