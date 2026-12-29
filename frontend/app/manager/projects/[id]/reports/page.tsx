import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import Icon from "@/components/Icon";
import AreaProgress from "@/components/manager/AreaProgress";
import DailyReport from "@/components/manager/DailyReport";
import Kpi, { Bar } from "@/components/manager/Kpi";
import ManagerAgent from "@/components/manager/ManagerAgent";
import PageHeader from "@/components/manager/PageHeader";
import PrintButton from "@/components/manager/PrintButton";
import { requireRole } from "@/lib/auth";
import { isLate } from "@/lib/board";
import { loadBoard } from "@/lib/boardData";
import { flattenTree } from "@/lib/locations";
import { photoUrl } from "@/lib/neon/photos";
import { formatDateTime, hoursBetween, localDateString, startOfLocalDay } from "@/lib/time";
import type { Attendance, LocationProgress } from "@/lib/types";

const RANGES = { today: 1, week: 7, month: 30, all: 0 } as const;
type Range = keyof typeof RANGES;
const PHOTOS = 30;

export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ range?: string; date?: string; worker?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { db } = await requireRole("manager");
  const t = await getTranslations("manager");
  const tr = await getTranslations("manager.reports");
  const locale = await getLocale();
  const base = `/manager/projects/${id}/reports`;
  const range: Range = sp.range && sp.range in RANGES ? (sp.range as Range) : "week";
  const today = localDateString();
  const todayStart = startOfLocalDay(today);
  // Local midnight `days - 1` days ago (12 hours of slack keep it right when the clock changes).
  const from = RANGES[range]
    ? startOfLocalDay(localDateString(new Date(todayStart.getTime() - (RANGES[range] - 1) * 86_400_000 + 12 * 3600_000))).toISOString()
    : "";
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : "";
  const worker = sp.worker && /^[0-9a-f-]{36}$/i.test(sp.worker) ? sp.worker : "";

  let shiftQuery = db.from("attendance").select("*").eq("project_id", id);
  if (from) shiftQuery = shiftQuery.gte("check_in_at", from);
  const [{ tasks, members, nameOf, pathOf }, { data: progress }, { data: shifts }] = await Promise.all([
    loadBoard(db, id),
    db.from("location_progress").select("*").eq("project_id", id).returns<LocationProgress[]>(),
    shiftQuery.returns<Attendance[]>(),
  ]);

  const done = tasks.filter((x) => x.status === "done");
  const closed = done.filter((x) => !from || (x.completed_at ?? "") >= from);
  const late = tasks.filter((x) => isLate(x, today)).length;
  const pct = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0;
  const hours = (shifts ?? []).reduce((sum, s) => sum + hoursBetween(s.check_in_at, s.check_out_at), 0);
  const photos = closed
    .filter((x) => x.photo_path && (!worker || x.completed_by === worker) && (!date || localDateString(new Date(x.completed_at!)) === date))
    .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));

  return (
    <>
      <PageHeader path={t("projects")} title={t("nav.reports")}>
        <nav aria-label={tr("period")} className="flex flex-wrap rounded-lg bg-tint-2 p-1">
          {(Object.keys(RANGES) as Range[]).map((r) => (
            <Link
              key={r}
              href={`${base}?range=${r}`}
              aria-current={range === r ? "true" : undefined}
              className={`flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${range === r ? "bg-navy text-white" : "text-muted hover:text-ink"}`}
            >
              {tr(`range.${r}`)}
            </Link>
          ))}
        </nav>
        <PrintButton label={tr("print")} />
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi edge label={tr("completion")} value={`${pct}%`} icon="verified">
          <Bar pct={pct} />
          <span className="mt-1.5 block">{t("board.closedOf", { done: done.length, total: tasks.length })}</span>
        </Kpi>
        <Kpi edge tone="accent" label={t("totalHours")} value={hours.toFixed(1)} icon="schedule">
          {tr(`range.${range}`)}
        </Kpi>
        <Kpi edge tone="go" label={tr("photos")} value={String(closed.length)} icon="photo_camera">
          {tr(`range.${range}`)}
        </Kpi>
        <Kpi edge tone={late ? "alert" : "navy"} label={t("overview.overdue")} value={String(late)} icon="warning" />
      </div>

      <ManagerAgent projectId={id} />
      <DailyReport projectId={id} />
      <AreaProgress rows={flattenTree(progress ?? [])} />

      <section aria-labelledby="gallery-title" className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-navy text-white">
            <Icon name="verified" className="size-6" />
          </span>
          <h2 id="gallery-title" className="text-lg font-semibold">
            {t("gallery")} ({photos.length})
          </h2>
          <form action={base} className="ms-auto flex flex-wrap gap-2" data-no-print>
            <input type="hidden" name="range" value={range} />
            <input type="date" name="date" defaultValue={date} className="input w-auto" aria-label={t("date")} />
            <select name="worker" defaultValue={worker} className="input w-auto" aria-label={t("worker")}>
              <option value="">{t("allWorkers")}</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.profiles?.full_name || m.profiles?.email}
                </option>
              ))}
            </select>
            <button className="btn-dark">{t("filter")}</button>
          </form>
        </div>
        {photos.length === 0 ? (
          <p className="card text-muted">{t("noPhotos")}</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {photos.slice(0, PHOTOS).map((p) => (
              <li key={p.id} className="overflow-hidden rounded-xl bg-white shadow-sm">
                <a href={photoUrl(p.id)} target="_blank" rel="noopener noreferrer" className="relative block aspect-[4/3] bg-tint-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoUrl(p.id)} alt={p.title} loading="lazy" className="size-full object-cover" />
                </a>
                <div className="space-y-2 p-4">
                  <h3 className="font-semibold"><bdi>{p.title}</bdi></h3>
                  {p.location_id && (
                    <p className="flex items-center gap-1 text-sm text-muted">
                      <Icon name="location_on" className="size-4 text-accent-strong" />
                      <bdi>{pathOf(p)}</bdi>
                    </p>
                  )}
                  <p className="flex flex-wrap justify-between gap-2 border-t border-stone-200 pt-2 text-xs font-semibold text-muted">
                    <span className="flex items-center gap-1">
                      <Icon name="person" className="size-4 text-accent-strong" />
                      {nameOf(p.completed_by)}
                    </span>
                    <span>{formatDateTime(p.completed_at, locale)}</span>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
