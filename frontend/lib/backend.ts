
/**
 * The backend service (../backend). Server-only: set BACKEND_URL (no trailing slash),
 * e.g. http://localhost:4000 locally or the backend's Railway URL.
 * Unset or unreachable, the manager home page simply hides the totals.
 */
export const BACKEND_URL = (process.env.BACKEND_URL ?? "").replace(/\/+$/, "");

/** GET a JSON endpoint as the signed-in user. Returns null when unset, unreachable or refused. */
export async function backendGet<T>(path: string, accessToken: string): Promise<T | null> {
  if (!BACKEND_URL || !accessToken) return null;
  try {
    const res = await fetch(`${BACKEND_URL}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
