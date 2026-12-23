"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { LOCALE_COOKIE, isLocale } from "@/lib/i18n";
import {
  SESSION_COOKIE,
  TOKEN_COOKIE,
  endSession,
  originFrom,
  signInWithPassword,
  signUpWithPassword,
  writeAuthCookies,
} from "@/lib/neon/auth";
import { SKIP_AUTO_LOGIN_COOKIE, isNeonConfigured } from "@/lib/neon/env";
import { dbFor, getUserDb } from "@/lib/neon/server";
import type { Profile } from "@/lib/types";

const LOCALE_OPTIONS = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" } as const;

export async function setLocale(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, LOCALE_OPTIONS);
  if (isNeonConfigured) {
    const session = await getUserDb();
    if (session) await session.db.from("profiles").update({ language: locale }).eq("id", session.userId);
  }
  revalidatePath("/", "layout");
}

/** Error code for the form (a key in `auth.errors`), or null when signed in. */
export async function authenticate(mode: "login" | "signup", form: FormData): Promise<{ error: string | null }> {
  if (!isNeonConfigured) return { error: "generic" };
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const fullName = String(form.get("full_name") ?? "").trim();
  if (!email || !password || (mode === "signup" && !fullName)) return { error: "generic" };

  try {
    const origin = originFrom(await headers());
    const result =
      mode === "login"
        ? await signInWithPassword(email, password, origin)
        : await signUpWithPassword(email, password, fullName, origin);
    if (!result.ok) {
      if (/USER_ALREADY_EXISTS/.test(result.code)) return { error: "exists" };
      if (/PASSWORD_TOO_SHORT/.test(result.code)) return { error: "shortPassword" };
      if (/INVALID_EMAIL_OR_PASSWORD|INVALID_PASSWORD|INVALID_EMAIL/.test(result.code)) return { error: "credentials" };
      console.error("neon auth refused:", result.code);
      return { error: "generic" };
    }

    // Creates the profile on the first sign-in; afterwards returns it unchanged (the role can't be changed).
    const { data, error } = await dbFor(result.auth.token).rpc(
      "ensure_profile",
      mode === "signup"
        ? { p_full_name: fullName, p_role: String(form.get("role")), p_language: String(form.get("language")) }
        : {},
    );
    const profile = (Array.isArray(data) ? data[0] : data) as Profile | null;
    if (error || !profile) {
      console.error("ensure_profile failed:", error?.message);
      return { error: "generic" };
    }

    const jar = await cookies();
    writeAuthCookies(jar, result.auth, origin);
    if (isLocale(profile.language)) jar.set(LOCALE_COOKIE, profile.language, LOCALE_OPTIONS);
    return { error: null };
  } catch (e) {
    console.error("sign-in failed:", e instanceof Error ? e.message : e);
    return { error: "generic" };
  }
}

export async function signOut() {
  const jar = await cookies();
  const session = jar.get(SESSION_COOKIE)?.value;
  if (session) await endSession(session, originFrom(await headers())).catch(() => {});
  jar.delete(SESSION_COOKIE);
  jar.delete(TOKEN_COOKIE);
  // Keep the owner auto-login off until the browser closes, so another account can sign in.
  jar.set(SKIP_AUTO_LOGIN_COOKIE, "1", { path: "/", httpOnly: true, sameSite: "lax" });
  redirect("/login");
}
