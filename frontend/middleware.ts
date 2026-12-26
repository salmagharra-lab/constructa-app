import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  TOKEN_COOKIE,
  isFresh,
  originFrom,
  renew,
  signInWithPassword,
  writeAuthCookies,
  type AuthSession,
} from "@/lib/neon/auth";
import { OWNER_DEVICE_COOKIE, SKIP_AUTO_LOGIN_COOKIE, isNeonConfigured } from "@/lib/neon/env";

// /api/neon/health is public (uptime checks); the rest of /api/* needs a session (401 otherwise).
const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/accessibility", "/privacy", "/owner-device", "/api/neon/health"];

// Owner auto-login (optional, set in .env.local; these are server-only, never NEXT_PUBLIC_).
// It works only in a browser that holds the owner device cookie, which /owner-device sets after
// checking OWNER_DEVICE_KEY. Anyone else (phones on the Wi-Fi, other computers) gets the normal login.
const OWNER_EMAIL = process.env.OWNER_AUTO_LOGIN_EMAIL ?? "";
const OWNER_PASSWORD = process.env.OWNER_AUTO_LOGIN_PASSWORD ?? "";
const OWNER_DEVICE_KEY = process.env.OWNER_DEVICE_KEY ?? "";

function isOwnerDevice(request: NextRequest) {
  return OWNER_DEVICE_KEY.length >= 32 && request.cookies.get(OWNER_DEVICE_COOKIE)?.value === OWNER_DEVICE_KEY;
}

export async function middleware(request: NextRequest) {
  if (!isNeonConfigured) return NextResponse.next();

  const origin = originFrom(request.headers);
  const path = request.nextUrl.pathname;
  let signedIn = isFresh(request.cookies.get(TOKEN_COOKIE)?.value);
  let fresh: AuthSession | null = null;
  let expired = false;

  // The 15-minute token ran out: get a new one with the long-lived session.
  const session = request.cookies.get(SESSION_COOKIE)?.value;
  if (!signedIn && session) {
    try {
      const renewed = await renew(session, origin);
      if (renewed === "invalid") expired = true;
      else fresh = renewed;
    } catch {
      // Neon Auth unreachable: keep the cookies, the next request tries again.
    }
  }

  let ownerSignIn = false;
  if (
    !signedIn &&
    !fresh &&
    OWNER_EMAIL &&
    OWNER_PASSWORD &&
    !request.cookies.has(SKIP_AUTO_LOGIN_COOKIE) &&
    isOwnerDevice(request)
  ) {
    const result = await signInWithPassword(OWNER_EMAIL, OWNER_PASSWORD, origin).catch(() => null);
    if (result?.ok) {
      fresh = result.auth;
      ownerSignIn = true;
    }
  }

  if (fresh) {
    signedIn = true;
    // Visible to the page rendered by this very request.
    request.cookies.set(SESSION_COOKIE, fresh.session);
    request.cookies.set(TOKEN_COOKIE, fresh.token);
  }

  let response: NextResponse;
  const isPublic = path === "/" || PUBLIC_PATHS.some((p) => path.startsWith(p));
  if (ownerSignIn && path === "/login") response = NextResponse.redirect(new URL("/", origin));
  else if (signedIn || isPublic) response = NextResponse.next({ request });
  else if (path.startsWith("/api/")) response = NextResponse.json({ error: "not_authenticated" }, { status: 401 });
  else response = NextResponse.redirect(new URL("/login", origin));

  if (fresh) writeAuthCookies(response.cookies, fresh, origin);
  else if (expired) {
    response.cookies.delete(SESSION_COOKIE);
    response.cookies.delete(TOKEN_COOKIE);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
