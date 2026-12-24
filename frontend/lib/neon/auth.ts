import { NEON_AUTH_BASE_URL } from "./env";

/**
 * Neon Auth (managed Better Auth) over its REST API. Edge-safe: middleware.ts uses it too.
 *
 * Two httpOnly cookies on this app's own domain:
 *  - SESSION_COOKIE: the long-lived Neon Auth session (sent only to Neon Auth, by the server).
 *  - TOKEN_COOKIE:   a 15-minute JWT for the Neon Data API. The middleware renews it.
 */
export const SESSION_COOKIE = "constructa_session";
export const TOKEN_COOKIE = "constructa_token";

const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
const TIMEOUT_MS = 10_000;

export type AuthSession = { session: string; token: string };
export type AuthResult = { ok: true; auth: AuthSession } | { ok: false; code: string };

type CookieOptions = { httpOnly: true; sameSite: "lax"; secure: boolean; path: string; maxAge: number };
type CookieWriter = { set(name: string, value: string, options: CookieOptions): unknown };

/** Public origin of the current request (Railway terminates HTTPS in front of the app). */
export function originFrom(headers: Headers): string {
  const host = headers.get("x-forwarded-host") ?? headers.get("host") ?? "localhost:3000";
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host);
  const proto = headers.get("x-forwarded-proto")?.split(",")[0].trim() || (local ? "http" : "https");
  return `${proto}://${host}`;
}

export function writeAuthCookies(jar: CookieWriter, auth: AuthSession, origin: string) {
  const base = { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https:"), path: "/", maxAge: SESSION_MAX_AGE } as const;
  jar.set(SESSION_COOKIE, auth.session, base);
  jar.set(TOKEN_COOKIE, auth.token, base);
}

/** User id and expiry read from a token. NOT verified here: the Data API verifies the signature on every query. */
export function readToken(token: string | undefined): { id: string; exp: number } | null {
  try {
    const part = token!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { sub, exp } = JSON.parse(atob(part)) as { sub?: unknown; exp?: unknown };
    return typeof sub === "string" && typeof exp === "number" ? { id: sub, exp } : null;
  } catch {
    return null;
  }
}

export function isFresh(token: string | undefined, marginSeconds = 60): token is string {
  const claims = readToken(token);
  return claims !== null && claims.exp - marginSeconds > Date.now() / 1000;
}

function call(path: string, origin: string, init: { body?: unknown; cookie?: string }) {
  const headers: Record<string, string> = { origin };
  if (init.cookie) headers.cookie = init.cookie;
  if (init.body) headers["content-type"] = "application/json";
  return fetch(`${NEON_AUTH_BASE_URL}/${path}`, {
    method: init.body ? "POST" : "GET",
    headers,
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/** Merge Set-Cookie headers from Neon Auth into a Cookie header value. */
function mergeCookies(current: string, res: Response): string {
  const jar = new Map<string, string>();
  const put = (pair: string) => {
    const i = pair.indexOf("=");
    if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  };
  current.split(";").forEach(put);
  res.headers.getSetCookie().forEach((c) => put(c.split(";")[0]));
  return [...jar].filter(([, v]) => v !== "").map(([k, v]) => `${k}=${v}`).join("; ");
}

/**
 * Exchange the session for a fresh token. "invalid" means signed out or expired;
 * a network failure throws, so a short outage doesn't sign anyone out.
 */
export async function renew(session: string, origin: string): Promise<AuthSession | "invalid"> {
  const res = await call("get-session", origin, { cookie: session });
  if (res.status >= 500 || res.status === 429) throw new Error(`neon auth ${res.status}`);
  const token = res.headers.get("set-auth-jwt");
  if (!res.ok || !token) return "invalid";
  return { session: mergeCookies(session, res), token };
}

async function start(path: string, body: unknown, origin: string): Promise<AuthResult> {
  const res = await call(path, origin, { body });
  if (!res.ok) {
    return { ok: false, code: await errorCode(res) };
  }
  const session = mergeCookies("", res);
  const auth = session ? await renew(session, origin) : "invalid";
  return auth === "invalid" ? { ok: false, code: "NO_SESSION" } : { ok: true, auth };
}

async function errorCode(res: Response): Promise<string> {
  const err = (await res.json().catch(() => null)) as { code?: string } | null;
  return err?.code ?? `HTTP_${res.status}`;
}

/** A request that doesn't sign in. Returns the error code, or null when it was accepted. */
async function send(path: string, body: unknown, origin: string): Promise<string | null> {
  const res = await call(path, origin, { body });
  return res.ok ? null : errorCode(res);
}

export const signInWithPassword = (email: string, password: string, origin: string) =>
  start("sign-in/email", { email, password }, origin);

/**
 * When the email must be confirmed, sign-up gives no session, and answers the same if the email is
 * already taken. So sign in with the same password: a new account answers EMAIL_NOT_VERIFIED, and it
 * refuses when the account was opened by someone with another password. Without this check, a person
 * confirming their email could activate an account whose password a stranger chose.
 */
export async function signUpWithPassword(email: string, password: string, name: string, origin: string): Promise<AuthResult> {
  const result = await start("sign-up/email", { email, password, name }, origin);
  if (result.ok || result.code !== "NO_SESSION") return result;
  const signIn = await signInWithPassword(email, password, origin);
  return !signIn.ok && signIn.code === "INVALID_EMAIL_OR_PASSWORD" ? { ok: false, code: "USER_ALREADY_EXISTS" } : signIn;
}

/** Confirms the email with the code sent to it, and signs in. */
export const verifyEmail = (email: string, otp: string, origin: string) =>
  start("email-otp/verify-email", { email, otp }, origin);

export const sendVerifyCode = (email: string, origin: string) =>
  send("email-otp/send-verification-otp", { email, type: "email-verification" }, origin);

export const sendResetCode = (email: string, origin: string) =>
  send("email-otp/request-password-reset", { email }, origin);

export const resetPassword = (email: string, otp: string, password: string, origin: string) =>
  send("email-otp/reset-password", { email, otp, password }, origin);

export async function endSession(session: string, origin: string): Promise<void> {
  await call("sign-out", origin, { body: {}, cookie: session });
}
