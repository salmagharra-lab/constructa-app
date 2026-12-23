import { rawSql } from "@neon/realtime/server";
import { apiSession } from "@/lib/apiAuth";
import { getRealtime } from "@/lib/neon/realtime";

export const dynamic = "force-dynamic";

/**
 * POST { projectId } -> sealed Neon Realtime live query that changes whenever attendance or tasks of the
 * project change (an optional push alternative to the dashboard's version polling).
 * Only the project's manager: the live query doesn't run under Row Level Security, so a member of the
 * project would receive their coworkers' shifts. The project id is bound server-side, and the client can't read or change the sealed SQL.
 */
export async function POST(request: Request) {
  const session = await apiSession("manager");
  if (!session.ok) return Response.json({ error: session.error }, { status: session.status });
  const { projectId } = (await request.json().catch(() => ({}))) as { projectId?: string };
  if (!projectId || !/^[0-9a-f-]{36}$/i.test(projectId)) return Response.json({ error: "bad_request" }, { status: 400 });
  const { data: project } = await session.db.from("projects").select("id").eq("id", projectId).eq("owner_id", session.userId).maybeSingle();
  if (!project) return Response.json({ error: "forbidden" }, { status: 403 });

  const query = rawSql<{ k: string; id: string; a: Date | null; b: Date | null }>(
    `SELECT 'a' AS k, id::text AS id, check_in_at AS a, check_out_at AS b FROM attendance WHERE project_id = $1::uuid
     UNION ALL
     SELECT 't', id::text, completed_at, null FROM tasks WHERE project_id = $1::uuid`,
    [projectId],
  );
  return Response.json({ sealed: await getRealtime().seal({ query }), url: process.env.NEON_REALTIME_URL });
}
