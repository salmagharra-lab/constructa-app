import "server-only";

// Neon Auth = Managed Better Auth. @neon/auth/next needs Next 16, and this app is on Next 15,
// so the server talks to the Better Auth REST API at NEON_AUTH_BASE_URL directly.
export const neonAuthBaseUrl = () => {
  const url = process.env.NEON_AUTH_BASE_URL;
  if (!url) throw new Error("NEON_AUTH_BASE_URL is not set (run `neon env pull`).");
  return url.replace(/\/$/, "");
};

export type NeonUser = { id: string; email: string; name?: string | null };

/** Resolves the signed-in Neon Auth user from the request's cookies, or null. */
export async function getNeonUser(request: Request): Promise<NeonUser | null> {
  const cookie = request.headers.get("cookie");
  if (!cookie) return null;
  const res = await fetch(`${neonAuthBaseUrl()}/get-session`, {
    headers: { cookie, origin: new URL(request.url).origin },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as { user?: NeonUser } | null;
  return data?.user ?? null;
}
