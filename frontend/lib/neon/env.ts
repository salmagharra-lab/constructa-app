/**
 * Neon settings. All of them are server-only: the browser talks only to this app,
 * and this app talks to Neon (so a network that blocks the database host doesn't matter).
 */
export const NEON_AUTH_BASE_URL = (process.env.NEON_AUTH_BASE_URL ?? "").replace(/\/+$/, "");
export const NEON_DATA_API_URL = (process.env.NEON_DATA_API_URL ?? "").replace(/\/+$/, "");
export const isNeonConfigured = Boolean(NEON_AUTH_BASE_URL && NEON_DATA_API_URL);

/** Set on sign-out so the owner auto-login (middleware.ts) stays off until the browser closes. */
export const SKIP_AUTO_LOGIN_COOKIE = "skip_auto_login";
/** Marks the owner's own browser for the auto-login (see middleware.ts and app/owner-device). */
export const OWNER_DEVICE_COOKIE = "owner_device";
