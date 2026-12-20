import { rawSql } from "@neon/realtime/server";
import { getNeonUser } from "@/lib/neon/auth";
import { getRealtime } from "@/lib/neon/realtime";

export const dynamic = "force-dynamic";

// POST -> sealed live query over the caller's own notes. The user id is bound server-side;
// the client cannot read or change the SQL or its parameters.
export async function POST(request: Request) {
  const user = await getNeonUser(request);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const query = rawSql<{ id: string; user_id: string; body: string; created_at: Date }>(
    "SELECT id, user_id, body, created_at FROM neon_notes WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
    [user.id],
  );
  return Response.json(await getRealtime().seal({ query }));
}
