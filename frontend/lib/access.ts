// Who may call an API route or action. Pure rules, no imports at run time, so `npm test` runs them directly.
import type { Role } from "./types";

export type Access = { ok: true; role: Role } | { ok: false; status: 401 | 403 | 502; error: string };

/** The result of reading the caller's own profile through the Data API. */
export type ProfileLookup = {
  data: { role: Role } | null;
  error: { message?: string } | null;
  status?: number;
};

/**
 * 401: the token is not accepted. 403: signed in, but the role is not allowed (or there is no profile).
 * 502: the database could not be asked, which must not look like a refusal.
 */
export function decideAccess({ data, error, status }: ProfileLookup, allowed: readonly Role[]): Access {
  if (error) {
    const refused = status === 401 || status === 403 || /jwt/i.test(error.message ?? "");
    return refused ? { ok: false, status: 401, error: "not_authenticated" } : { ok: false, status: 502, error: "generic" };
  }
  if (!data || !allowed.includes(data.role)) return { ok: false, status: 403, error: "forbidden" };
  return { ok: true, role: data.role };
}
