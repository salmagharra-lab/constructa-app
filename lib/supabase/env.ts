export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Set on sign-out so the owner auto-login (middleware.ts) stays off until the browser closes. */
export const SKIP_AUTO_LOGIN_COOKIE = "skip_auto_login";
/** Marks the owner's own browser for the auto-login (see middleware.ts and app/owner-device). */
export const OWNER_DEVICE_COOKIE = "owner_device";
