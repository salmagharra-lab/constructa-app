import { redirect } from "next/navigation";
import { isNeonConfigured } from "./neon/env";
import { getUserDb } from "./neon/server";
import type { Profile, Role } from "./types";

export async function getSession() {
  if (!isNeonConfigured) redirect("/");
  const session = await getUserDb();
  if (!session) redirect("/login");
  const { data: profile, error } = await session.db.from("profiles").select("*").eq("id", session.userId).maybeSingle<Profile>();
  // A database hiccup shows the error page; it must not look like being signed out.
  if (error && !/jwt/i.test(error.message)) throw new Error("profile query failed");
  if (!profile) redirect("/login");
  return { ...session, profile };
}

export async function requireRole(role: Role) {
  const session = await getSession();
  if (session.profile.role !== role) redirect("/");
  return session;
}
