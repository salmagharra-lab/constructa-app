import { getNeonUser } from "@/lib/neon/auth";
import { presignGet, presignPut } from "@/lib/neon/storage";

export const dynamic = "force-dynamic";

const safeName = (n: string) => n.replace(/[^\w.-]+/g, "_").slice(0, 100);

// POST { filename, contentType } -> presigned PUT url for a key under the caller's own prefix.
export async function POST(request: Request) {
  const user = await getNeonUser(request);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { filename, contentType } = (await request.json().catch(() => ({}))) as {
    filename?: string;
    contentType?: string;
  };
  if (!filename || !contentType) return Response.json({ error: "filename and contentType required" }, { status: 400 });
  const key = `${user.id}/${crypto.randomUUID()}-${safeName(filename)}`;
  return Response.json({ key, url: await presignPut(key, contentType) });
}

// GET ?key=... -> presigned GET url, only for keys under the caller's own prefix.
export async function GET(request: Request) {
  const user = await getNeonUser(request);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const key = new URL(request.url).searchParams.get("key") ?? "";
  if (!key.startsWith(`${user.id}/`) || key.includes("..")) return Response.json({ error: "Forbidden" }, { status: 403 });
  return Response.json({ url: await presignGet(key) });
}
