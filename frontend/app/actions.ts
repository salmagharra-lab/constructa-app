"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { authError, readCode, type AuthError } from "@/lib/authErrors";
import { LOCALE_COOKIE, isLocale } from "@/lib/i18n";
import {
  SESSION_COOKIE,
  TOKEN_COOKIE,
  endSession,
  originFrom,
  resetPassword,
  sendResetCode,
  sendVerifyCode,
  signInWithPassword,
  signUpWithPassword,
  verifyEmail,
  writeAuthCookies,
  type AuthResult,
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

export type AuthReply = { error: AuthError | null };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/** Runs one Neon Auth step; an unreachable server becomes the general error. */
async function attempt(step: (origin: string) => Promise<AuthReply>): Promise<AuthReply> {
  if (!isNeonConfigured) return { error: "generic" };
  try {
    return await step(originFrom(await headers()));
  } catch (e) {
    console.error("sign-in failed:", e instanceof Error ? e.message : e);
    return { error: "generic" };
  }
}

function refused(code: string): AuthReply {
  const error = authError(code);
  if (error === "generic") console.error("neon auth refused:", code);
  return { error };
}

/** Creates the profile (always a worker) on the first sign-in, and sets the cookies. */
async function enter(result: AuthResult, origin: string, newProfile: Record<string, string> = {}): Promise<AuthReply> {
  if (!result.ok) return refused(result.code);
  const { data, error } = await dbFor(result.auth.token).rpc("ensure_profile", newProfile);
  const profile = (Array.isArray(data) ? data[0] : data) as Profile | null;
  if (error || !profile) {
    console.error("ensure_profile failed:", error?.message);
    return { error: "generic" };
  }

  const jar = await cookies();
  writeAuthCookies(jar, result.auth, origin);
  if (isLocale(profile.language)) jar.set(LOCALE_COOKIE, profile.language, LOCALE_OPTIONS);
  return { error: null };
}

/** Used only when the profile doesn't exist yet; without a name the database takes the one given to Neon Auth. */
const newProfile = (form: FormData) => ({ p_full_name: text(form, "full_name"), p_language: text(form, "language") });

/** `error` is null when signed in, and "verify" when the emailed code is needed (verifyCode). */
export async function authenticate(mode: "login" | "signup", form: FormData): Promise<AuthReply> {
  const email = text(form, "email");
  const password = String(form.get("password") ?? "");
  const fullName = text(form, "full_name");
  if (!email || !password || (mode === "signup" && !fullName)) return { error: "generic" };
  return attempt(async (origin) => {
    // For a new account Neon Auth sends the code by itself.
    if (mode === "signup") return enter(await signUpWithPassword(email, password, fullName, origin), origin, newProfile(form));
    const result = await signInWithPassword(email, password, origin);
    if (!result.ok && result.code === "EMAIL_NOT_VERIFIED") {
      const failed = await sendVerifyCode(email, origin);
      if (failed) return refused(failed);
    }
    return enter(result, origin);
  });
}

/** The code from the email: confirms the address and signs in. */
export async function verifyCode(form: FormData): Promise<AuthReply> {
  const email = text(form, "email");
  const code = readCode(form.get("code"));
  if (!email || !code) return { error: "code" };
  return attempt(async (origin) => enter(await verifyEmail(email, code, origin), origin, newProfile(form)));
}

export async function resendCode(email: string): Promise<AuthReply> {
  return attempt(async (origin) => {
    const code = await sendVerifyCode(String(email).trim(), origin);
    return code ? refused(code) : { error: null };
  });
}

/** Sends a reset code. The answer is the same whether or not the email has an account. */
export async function requestReset(email: string): Promise<AuthReply> {
  return attempt(async (origin) => {
    const code = await sendResetCode(String(email).trim(), origin);
    if (!code) return { error: null };
    if (/USER_NOT_FOUND/.test(code)) return { error: null };
    return refused(code);
  });
}

/** Sets the new password with the emailed code, then signs in with it. */
export async function finishReset(form: FormData): Promise<AuthReply> {
  const email = text(form, "email");
  const password = String(form.get("password") ?? "");
  const code = readCode(form.get("code"));
  if (!email || !code) return { error: "code" };
  if (password.length < 8) return { error: "shortPassword" };
  return attempt(async (origin) => {
    const failed = await resetPassword(email, code, password, origin);
    // An unknown email must look like a wrong code.
    if (failed) return /USER_NOT_FOUND/.test(failed) ? { error: "code" } : refused(failed);
    return enter(await signInWithPassword(email, password, origin), origin);
  });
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
