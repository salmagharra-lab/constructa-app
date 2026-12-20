import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  OWNER_DEVICE_COOKIE,
  SKIP_AUTO_LOGIN_COOKIE,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  isSupabaseConfigured,
} from "@/lib/supabase/env";

// /api/neon/* routes do their own Neon Auth check and return 401 (no redirect to /login).
const PUBLIC_PATHS = ["/login", "/signup", "/accessibility", "/owner-device", "/api/neon"];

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
  if (!isSupabaseConfigured) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  let {
    data: { user },
  } = await supabase.auth.getUser();

  if (
    !user &&
    OWNER_EMAIL &&
    OWNER_PASSWORD &&
    !request.cookies.has(SKIP_AUTO_LOGIN_COOKIE) &&
    isOwnerDevice(request)
  ) {
    const { data } = await supabase.auth.signInWithPassword({ email: OWNER_EMAIL, password: OWNER_PASSWORD });
    user = data.user;
    if (user && request.nextUrl.pathname === "/login") {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      const redirect = NextResponse.redirect(url);
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      return redirect;
    }
  }

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));
  if (!user && !isPublic && path !== "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
