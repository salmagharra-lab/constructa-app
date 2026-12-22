import "server-only";
import { NeonPostgrestClient } from "@neon/postgrest-js";
import { cookies } from "next/headers";
import { TOKEN_COOKIE, isFresh, readToken } from "./auth";
import { NEON_DATA_API_URL } from "./env";

/** Neon Data API client acting as the owner of `token`, so Row Level Security decides what it sees. */
export function dbFor(token: string) {
  return new NeonPostgrestClient({
    dataApiUrl: NEON_DATA_API_URL,
    options: { global: { fetch, headers: { Authorization: `Bearer ${token}` } } },
  });
}

/** The signed-in user's client, or null. middleware.ts has already renewed the token. */
export async function getUserDb() {
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  if (!isFresh(token, 0)) return null;
  return { db: dbFor(token), userId: readToken(token)!.id, token };
}
