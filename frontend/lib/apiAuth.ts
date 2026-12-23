import "server-only";
import { decideAccess } from "./access";
import { getUserDb } from "./neon/server";
import type { Role } from "./types";

/**
 * The signed-in user, if their role is one of `allowed`. For API routes and actions, which answer
 * with a status or an error code. Pages use requireRole (lib/auth.ts), which redirects.
 */
export async function apiSession(...allowed: Role[]) {
  const session = await getUserDb();
  if (!session) return { ok: false, status: 401, error: "not_authenticated" } as const;
  // The role is read with the caller's token, so the Data API verifies its signature here.
  const lookup = await session.db.from("profiles").select("role").eq("id", session.userId).maybeSingle<{ role: Role }>();
  const access = decideAccess(lookup, allowed);
  return access.ok ? { ...session, ok: true as const, role: access.role } : access;
}
