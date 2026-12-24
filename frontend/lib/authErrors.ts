// Neon Auth error codes -> a key of `auth.errors`-style messages. Pure, so `npm test` runs it directly.
export type AuthError = "credentials" | "exists" | "shortPassword" | "code" | "tooMany" | "verify" | "generic";

/** "verify" is not a failure: the password is right (or the account is new), and the emailed code is missing. */
export function authError(code: string): AuthError {
  if (/EMAIL_NOT_VERIFIED/.test(code)) return "verify";
  if (/USER_ALREADY_EXISTS/.test(code)) return "exists";
  if (/PASSWORD_TOO_SHORT/.test(code)) return "shortPassword";
  if (/INVALID_OTP|OTP_EXPIRED|TOO_MANY_ATTEMPTS/.test(code)) return "code";
  if (/HTTP_429|TOO_MANY_REQUESTS|RATE_LIMIT/.test(code)) return "tooMany";
  if (/INVALID_EMAIL_OR_PASSWORD|INVALID_PASSWORD|INVALID_EMAIL/.test(code)) return "credentials";
  return "generic";
}

/** The emailed code is 6 digits; people paste it with spaces. Null when it can't be a code. */
export function readCode(value: unknown): string | null {
  const digits = String(value ?? "").replace(/\s/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}
