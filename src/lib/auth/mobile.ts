const SUPER_ADMIN_MOBILE = "9909520532";

export function isSuperAdminMobile(input: string): boolean {
  return normalizeMobile(input) === SUPER_ADMIN_MOBILE;
}

/**
 * Normalizes a mobile number string to digits (strips spaces, +, -, parentheses).
 * Normalizes 11-digit "0XXXXXXXXXX" and 12-digit "91XXXXXXXXXX" Indian numbers to 10 digits.
 * Returns null if the resulting digit count is outside 7..15.
 */
export function normalizeMobile(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);

  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}
