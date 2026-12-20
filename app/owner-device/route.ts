import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { OWNER_DEVICE_COOKIE, SKIP_AUTO_LOGIN_COOKIE } from "@/lib/supabase/env";

/**
 * Opened once on the owner's computer: /owner-device?key=<OWNER_DEVICE_KEY from .env.local>.
 * Marks this browser as the owner's, so middleware.ts signs it in automatically.
 */
export function GET(request: NextRequest) {
  const expected = process.env.OWNER_DEVICE_KEY ?? "";
  const given = request.nextUrl.searchParams.get("key") ?? "";
  const ok =
    expected.length >= 32 &&
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected));

  const url = request.nextUrl.clone();
  url.search = "";
  url.pathname = ok ? "/" : "/login";
  const response = NextResponse.redirect(url);
  if (ok) {
    response.cookies.set(OWNER_DEVICE_COOKIE, expected, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 60 * 60 * 24 * 400,
    });
    response.cookies.delete(SKIP_AUTO_LOGIN_COOKIE);
  }
  return response;
}
