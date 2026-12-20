import { getNeonUser } from "@/lib/neon/auth";
import { getPool } from "@/lib/neon/db";

export const dynamic = "force-dynamic";

// POST { body } -> inserts a note for the signed-in user; returns the row and its txid
// (for awaitTxId on the client's live query).
export async function POST(request: Request) {
  const user = await getNeonUser(request);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { body } = (await request.json().catch(() => ({}))) as { body?: string };
  if (!body?.trim() || body.length > 2000) return Response.json({ error: "body required (max 2000)" }, { status: 400 });
  const { rows } = await getPool().query(
    "insert into neon_notes (user_id, body) values ($1, $2) returning id, body, created_at, pg_current_xact_id()::text as txid",
    [user.id, body.trim()],
  );
  return Response.json(rows[0], { status: 201 });
}
