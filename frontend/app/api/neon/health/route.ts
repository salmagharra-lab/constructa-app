import { getPool } from "@/lib/neon/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { rows } = await getPool().query("select 1 as ok");
    return Response.json({ postgres: rows[0].ok === 1 });
  } catch {
    return Response.json({ postgres: false }, { status: 503 });
  }
}
