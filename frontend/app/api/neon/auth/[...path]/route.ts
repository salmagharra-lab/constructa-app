import { neonAuthBaseUrl } from "@/lib/neon/auth";

// Same-origin proxy to Neon Auth (Managed Better Auth), e.g. POST /api/neon/auth/sign-up/email.
// Only the documented Better Auth endpoints are forwarded.
const ALLOWED = new Set(["sign-up/email", "sign-in/email", "sign-out", "get-session"]);

async function proxy(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/");
  if (!ALLOWED.has(path)) return Response.json({ error: "Not found" }, { status: 404 });

  const headers = new Headers({ origin: new URL(request.url).origin });
  const cookie = request.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  const body = request.method === "GET" ? undefined : await request.text();
  if (body) headers.set("content-type", "application/json");

  const upstream = await fetch(`${neonAuthBaseUrl()}/${path}`, {
    method: request.method,
    headers,
    body,
    cache: "no-store",
  });

  const out = new Headers({ "content-type": upstream.headers.get("content-type") ?? "application/json" });
  for (const c of upstream.headers.getSetCookie()) {
    // The cookie is issued for the Neon Auth host; re-issue it for this app's origin.
    out.append("set-cookie", c.replace(/;\s*domain=[^;]*/i, "").replace(/;\s*samesite=none/i, "; SameSite=Lax"));
  }
  return new Response(await upstream.text(), { status: upstream.status, headers: out });
}

export const GET = proxy;
export const POST = proxy;
