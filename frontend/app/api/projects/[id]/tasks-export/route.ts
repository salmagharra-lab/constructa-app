import { getTranslations } from "next-intl/server";
import { csvCell, columnOf, isLate, shortId } from "@/lib/board";
import { loadBoard } from "@/lib/boardData";
import { apiSession } from "@/lib/apiAuth";
import { formatDateTime, localDateString } from "@/lib/time";

/** All tasks of the project as CSV, which Excel opens. Only the project's manager gets it. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await apiSession("manager");
  if (!session.ok) return Response.json({ error: session.error }, { status: session.status });
  const { data: project } = await session.db.from("projects").select("id").eq("id", id).eq("owner_id", session.userId).maybeSingle();
  if (!project) return Response.json({ error: "not_owner" }, { status: 403 });

  const t = await getTranslations("manager");
  const tb = await getTranslations("manager.board");
  const { tasks, nameOf, whoOf, pathOf } = await loadBoard(session.db, id);
  const today = localDateString();
  const rows = [
    ["#", tb("task"), t("location"), t("assign"), tb("trade"), t("dueDate"), tb("state"), tb("closedBy"), tb("closedAt")],
    ...tasks.map((x) => [
      shortId(x.id),
      x.title,
      pathOf(x),
      whoOf(x, t("everyone")),
      x.trade,
      x.due_date,
      tb(`status.${isLate(x, today) ? "late" : columnOf(x, today)}`),
      x.completed_by ? nameOf(x.completed_by) : "",
      x.completed_at ? formatDateTime(x.completed_at, "he") : "",
    ]),
  ];
  // The BOM makes Excel read Hebrew, Arabic and Thai correctly.
  const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="constructa-tasks-${today}.csv"`,
      "cache-control": "no-store",
    },
  });
}
