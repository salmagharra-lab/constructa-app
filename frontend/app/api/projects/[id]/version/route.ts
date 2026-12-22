import { createHash } from "node:crypto";
import { getUserDb } from "@/lib/neon/server";

/**
 * A short fingerprint of the project's attendance and tasks. The dashboard asks for it every few
 * seconds and re-renders only when it changes. RLS applies: other projects give an empty result.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getUserDb();
  if (!session) return Response.json({ error: "not_authenticated" }, { status: 401 });
  const { db } = session;
  const [shifts, tasks] = await Promise.all([
    db.from("attendance").select("id, check_in_at, check_out_at, edited_at").eq("project_id", id).order("check_in_at", { ascending: false }).order("id").limit(200),
    db.from("tasks").select("id, status, due_date, completed_at").eq("project_id", id).order("id"),
  ]);
  if (shifts.error || tasks.error) return Response.json({ error: "generic" }, { status: 502 });
  const version = createHash("sha1").update(JSON.stringify([shifts.data, tasks.data])).digest("hex");
  return Response.json({ version }, { headers: { "cache-control": "no-store" } });
}
