import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import ErrorBanner from "@/components/ErrorBanner";
import Icon from "@/components/Icon";
import AssignmentSuggestions, { type PendingSuggestion } from "@/components/manager/AssignmentSuggestions";
import BoardCard, { DeleteTask, PriorityChip, type BoardItem } from "@/components/manager/BoardCard";
import PageHeader from "@/components/manager/PageHeader";
import PrintButton from "@/components/manager/PrintButton";
import type { SuggestionFacts } from "@/lib/assign";
import { requireRole } from "@/lib/auth";
import { columnOf, filterTasks, isLate, shortId, type Column, type StatusFilter } from "@/lib/board";
import { loadBoard } from "@/lib/boardData";
import { flattenTree, locationParts, locationPath } from "@/lib/locations";
import { photoUrl } from "@/lib/neon/photos";
import { formatDateTime, localDateString } from "@/lib/time";

type Search = Partial<Record<"error" | "note" | "q" | "building" | "floor" | "unit" | "trade" | "assign" | "date" | "status" | "view", string>>;

const STATUSES: StatusFilter[] = ["all", "planned", "today", "done", "late"];
const PER_COLUMN = 30;
const COLUMNS: { key: Column; dot: string; badge: string; box: string }[] = [
  { key: "planned", dot: "bg-stone-400", badge: "bg-tint-4 text-navy-soft", box: "" },
  { key: "today", dot: "bg-accent", badge: "bg-accent-soft text-accent-strong", box: "ring-2 ring-accent/30" },
  { key: "done", dot: "bg-go", badge: "bg-go-soft text-go-strong", box: "" },
];

export default async function TasksPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { db } = await requireRole("manager");
  const t = await getTranslations("manager");
  const tb = await getTranslations("manager.board");
  const tk = await getTranslations("kinds");
  const locale = await getLocale();
  const today = localDateString();
  const base = `/manager/projects/${id}/tasks`;

  const { tasks, locations, teams, members, nameOf, whoOf, pathOf } = await loadBoard(db, id);
  // Migration 0005 adds the planning data. Without it the suggestions are hidden.
  const { data: waiting, error: planningError } = await db
    .from("assignment_suggestions")
    .select("id, suggested_user_id, reason, facts, tasks(title)")
    .eq("project_id", id)
    .eq("status", "pending")
    .order("created_at")
    .returns<{ id: string; suggested_user_id: string; reason: string | null; facts: SuggestionFacts; tasks: { title: string } | null }[]>();
  const suggestions: PendingSuggestion[] = (waiting ?? []).map((s) => ({
    id: s.id,
    title: s.tasks?.title ?? "",
    worker: nameOf(s.suggested_user_id),
    reason: s.reason,
    facts: s.facts,
  }));

  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const filters = {
    q: text(sp.q),
    places: [text(sp.building), text(sp.floor), text(sp.unit)],
    trade: text(sp.trade),
    assign: text(sp.assign),
    date: /^\d{4}-\d{2}-\d{2}$/.test(text(sp.date)) ? text(sp.date) : "",
  };
  const status = STATUSES.includes(sp.status as StatusFilter) ? (sp.status as StatusFilter) : "all";
  const table = sp.view === "table";
  const kept: Record<string, string> = {
    q: filters.q,
    building: filters.places[0],
    floor: filters.places[1],
    unit: filters.places[2],
    trade: filters.trade,
    assign: filters.assign,
    date: filters.date,
    status: status === "all" ? "" : status,
    view: table ? "table" : "",
  };
  const href = (change: Record<string, string>) => {
    const query = new URLSearchParams(Object.entries({ ...kept, ...change }).filter(([, v]) => v)).toString();
    return query ? `${base}?${query}` : base;
  };
  const back = href({});

  const found = filterTasks(tasks, filters, locations, (x) => [x.title, x.instructions, x.trade, pathOf(x), whoOf(x, ""), shortId(x.id)].join(" "));
  const inStatus = (s: StatusFilter) => found.filter((x) => s === "all" || (s === "late" ? isLate(x, today) : columnOf(x, today) === s));
  const shown = inStatus(status);
  const item = (task: (typeof tasks)[number]): BoardItem => ({
    task,
    parts: locationParts(locations, task.location_id),
    who: whoOf(task, t("everyone")),
    doneBy: nameOf(task.completed_by),
  });

  const tree = flattenTree(locations);
  const placesOf = (kinds: string[]) => tree.filter((l) => kinds.includes(l.kind)).map((l) => ({ value: l.id, label: `${tk(l.kind)} ${locationPath(locations, l.id)}` }));
  const trades = [...new Set(tasks.map((x) => x.trade).filter((x): x is string => !!x))].sort();
  const selects = [
    { name: "building", label: tk("building"), options: placesOf(["building"]) },
    { name: "floor", label: tk("floor"), options: placesOf(["floor"]) },
    { name: "unit", label: tb("unitOrArea"), options: placesOf(["unit", "room", "area"]) },
    { name: "trade", label: tb("trade"), options: trades.map((x) => ({ value: x, label: x })) },
    {
      name: "assign",
      label: tb("teamOrWorker"),
      options: [
        ...teams.map((x) => ({ value: `team:${x.id}`, label: `${t("teamPrefix")} ${x.name}` })),
        ...members.map((m) => ({ value: `user:${m.user_id}`, label: m.profiles?.full_name || m.profiles?.email || "—" })),
      ],
    },
  ];

  const doneCount = tasks.filter((x) => x.status === "done").length;
  const lateCount = tasks.filter((x) => isLate(x, today)).length;
  const onTime = tasks.length ? Math.round(((tasks.length - lateCount) / tasks.length) * 100) : 100;

  return (
    <>
      <ErrorBanner code={sp.error} />

      <PageHeader path={t("projects")} title={tb("title")}>
        <div role="group" aria-label={tb("view")} className="flex rounded-lg bg-tint-2 p-1">
          {[
            { on: !table, label: tb("kanban"), icon: "view_kanban" as const, view: "" },
            { on: table, label: tb("table"), icon: "table_rows" as const, view: "table" },
          ].map((v) => (
            <Link
              key={v.label}
              href={href({ view: v.view })}
              aria-current={v.on ? "true" : undefined}
              className={`flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-semibold ${v.on ? "bg-white shadow-sm" : "text-muted hover:text-ink"}`}
            >
              <Icon name={v.icon} className="size-[18px]" />
              {v.label}
            </Link>
          ))}
        </div>
        <a href={`/api/projects/${id}/tasks-export`} className="btn-ghost text-sm" download>
          <Icon name="download" />
          {tb("export")}
        </a>
        <PrintButton label={tb("print")} />
        <Link href={`${base}/new`} className="btn-primary">
          <Icon name="add_circle" className="size-[22px]" />
          {tb("newTask")}
        </Link>
      </PageHeader>

      <section aria-labelledby="filter-title" className="card space-y-4" data-no-print>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="filter-title" className="flex items-center gap-2 text-sm font-semibold">
            <Icon name="tune" className="text-accent-strong" />
            {tb("filterTitle")}
          </h2>
          <p className="flex items-center gap-3 text-sm font-semibold text-muted">
            <Link href={table ? `${base}?view=table` : base} className="flex min-h-11 items-center gap-1 underline-offset-4 hover:underline">
              <Icon name="restart_alt" className="size-4" />
              {tb("reset")}
            </Link>
            <span role="status">{tb("found", { count: shown.length })}</span>
          </p>
        </div>
        <form action={base} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-8">
          {table && <input type="hidden" name="view" value="table" />}
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          {selects.map((s) => (
            <label key={s.name} className="block rounded-lg bg-tint p-2 focus-within:ring-2 focus-within:ring-navy">
              <span className="block text-xs font-bold text-muted">{s.label}</span>
              <select name={s.name} defaultValue={kept[s.name]} className="min-h-9 w-full cursor-pointer bg-transparent text-sm font-semibold outline-none">
                <option value="">{tb("all")}</option>
                {s.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="block rounded-lg bg-tint p-2 focus-within:ring-2 focus-within:ring-navy">
            <span className="block text-xs font-bold text-muted">{t("date")}</span>
            <input type="date" name="date" defaultValue={filters.date} className="min-h-9 w-full bg-transparent text-sm font-semibold outline-none" />
          </label>
          <label className="block rounded-lg bg-tint p-2 focus-within:ring-2 focus-within:ring-navy">
            <span className="block text-xs font-bold text-muted">{tb("freeText")}</span>
            <input type="search" name="q" defaultValue={filters.q} className="min-h-9 w-full bg-transparent text-sm font-semibold outline-none" />
          </label>
          <button className="btn-dark h-full">{t("filter")}</button>
        </form>
        <nav aria-label={tb("quick")} className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-muted">{tb("quick")}:</span>
          {STATUSES.map((s) => (
            <Link
              key={s}
              href={href({ status: s === "all" ? "" : s })}
              aria-current={status === s ? "true" : undefined}
              className={`flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ${
                status === s ? "bg-navy text-white" : s === "late" ? "bg-alert-soft text-alert-strong hover:bg-alert-soft/70" : "bg-tint-2 hover:bg-tint-3"
              }`}
            >
              {s !== "all" && <span aria-hidden className={`size-2 rounded-full ${s === "late" ? "bg-alert" : COLUMNS.find((c) => c.key === s)!.dot}`} />}
              {tb(`status.${s}`)}
              <span className={`rounded-full px-2 text-xs ${status === s ? "bg-white/20" : "bg-white text-ink"}`}>{inStatus(s).length}</span>
            </Link>
          ))}
        </nav>
      </section>

      {table ? (
        <section aria-label={tb("table")} className="overflow-x-auto rounded-xl bg-white shadow-sm">
          <table className="w-full min-w-[56rem] text-start text-sm">
            <thead className="bg-tint-2 text-xs font-bold text-navy-soft">
              <tr>
                {[tb("task"), t("location"), t("assign"), t("dueDate"), tb("state"), tb("photo")].map((h) => (
                  <th key={h} scope="col" className="p-4 text-start">
                    {h}
                  </th>
                ))}
                <th scope="col" className="p-4">
                  <span className="sr-only">{tb("actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {shown.map((task) => {
                const late = isLate(task, today);
                return (
                  <tr key={task.id}>
                    <td className="p-4">
                      <span dir="ltr" className="block text-start text-xs font-bold text-muted">{shortId(task.id)}</span>
                      <span className="block font-semibold"><bdi>{task.title}</bdi></span>
                      {task.status === "open" && <PriorityChip task={task} />}
                    </td>
                    <td className="p-4"><bdi>{pathOf(task) || "—"}</bdi></td>
                    <td className="p-4"><bdi>{whoOf(task, t("everyone"))}</bdi></td>
                    <td className="p-4 tabular-nums"><span dir="ltr">{task.due_date}</span></td>
                    <td className="p-4">
                      <span className={`chip ${task.status === "done" ? "bg-go-soft text-go-strong" : late ? "bg-alert text-white" : columnOf(task, today) === "today" ? "bg-accent-soft text-accent-strong" : "bg-tint-3 text-ink"}`}>
                        {tb(`status.${late ? "late" : columnOf(task, today)}`)}
                      </span>
                      {task.status === "done" && (
                        <span className="mt-1 block text-xs text-muted">
                          {nameOf(task.completed_by)} · {formatDateTime(task.completed_at, locale)}
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      {task.photo_path ? (
                        <a href={photoUrl(task.id)} target="_blank" rel="noopener noreferrer" aria-label={`${tb("photo")}: ${task.title}`} className="grid size-11 place-items-center rounded-lg bg-tint-3">
                          <Icon name="photo_camera" />
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-4"><DeleteTask task={task} back={back} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length === 0 && <p className="p-6 text-center text-muted">{tb("empty")}</p>}
        </section>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {COLUMNS.map((c) => {
            const list = shown.filter((x) => columnOf(x, today) === c.key);
            if (c.key === "done") list.sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
            return (
              <section key={c.key} aria-labelledby={`col-${c.key}`} className={`space-y-4 rounded-xl bg-tint-2/70 p-4 ${c.box}`}>
                <h2 id={`col-${c.key}`} className="flex items-center gap-2 text-lg font-semibold">
                  <span aria-hidden className={`size-3 rounded-full ${c.dot}`} />
                  {tb(`status.${c.key}`)}
                  <span className={`chip ${c.badge}`}>{list.length}</span>
                </h2>
                {list.length === 0 ? (
                  <p className="rounded-xl bg-white p-4 text-sm text-muted">{tb("empty")}</p>
                ) : (
                  <ul className="space-y-3">
                    {list.slice(0, PER_COLUMN).map((task) => (
                      <li key={task.id}>
                        <BoardCard item={item(task)} today={today} back={back} />
                      </li>
                    ))}
                  </ul>
                )}
                {list.length > PER_COLUMN && (
                  <Link href={href({ view: "table", status: c.key })} className="btn-ghost w-full text-sm">
                    {tb("showAll", { count: list.length })}
                  </Link>
                )}
              </section>
            );
          })}
        </div>
      )}

      {!planningError && (
        <div data-no-print>
          <AssignmentSuggestions projectId={id} items={suggestions} note={sp.note} />
        </div>
      )}

      <section aria-label={tb("onTimeTitle")} className="flex flex-wrap items-center gap-6 rounded-xl bg-navy p-5 text-white shadow-md">
        <p className="flex items-center gap-4">
          <span className="grid h-16 min-w-20 place-items-center rounded-lg bg-white/10 px-2 text-2xl font-bold text-[#7ffc97]">{onTime}%</span>
          <span>
            <span className="block text-lg font-semibold">{tb("onTimeTitle")}</span>
            <span className="block text-sm text-on-navy">{tb("onTimeNote")}</span>
          </span>
        </p>
        <dl className="ms-auto grid grid-cols-3 gap-3 text-center">
          {[
            [tb("total"), tasks.length],
            [tb("status.done"), doneCount],
            [tb("status.late"), lateCount],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse rounded-lg bg-white/10 px-4 py-2">
              <dt className="text-xs text-on-navy">{label}</dt>
              <dd className="text-2xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <Link href={`/manager/projects/${id}/reports#report-title`} className="btn-primary" data-no-print>
          <Icon name="assignment" />
          {t("report.title")}
        </Link>
      </section>
    </>
  );
}
