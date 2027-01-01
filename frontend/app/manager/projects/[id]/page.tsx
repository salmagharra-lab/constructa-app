import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import Icon from "@/components/Icon";
import AreaProgress from "@/components/manager/AreaProgress";
import DelayAlerts from "@/components/manager/DelayAlerts";
import ExceptionsQueue from "@/components/manager/ExceptionsQueue";
import Hero, { HeroBadge } from "@/components/manager/Hero";
import Kpi, { Bar } from "@/components/manager/Kpi";
import RealtimeRefresher from "@/components/manager/RealtimeRefresher";
import { requireRole } from "@/lib/auth";
import { buildExceptions } from "@/lib/exceptions";
import { triageExceptions } from "@/lib/triage";
import { photoUrl } from "@/lib/neon/photos";
import { flattenTree, locationPath } from "@/lib/locations";
import { findDelays, type ProgressTask } from "@/lib/progress";
import { formatDateTime, formatTime, hoursBetween, localDateString, startOfLocalDay } from "@/lib/time";
import type { Attendance, LocationProgress, LocationRow, Member, Project, Task, Team } from "@/lib/types";

type AttendanceWithName = Attendance & { profiles: { full_name: string; email: string | null } | null };

export default async function ProjectDashboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, profile } = await requireRole("manager");
  const t = await getTranslations("manager");
  const locale = await getLocale();
  const base = `/manager/projects/${id}`;

  const today = localDateString();
  const dayStart = startOfLocalDay(today).toISOString();

  const [
    { data: shifts },
    { data: progress },
    { data: allTasks },
    { data: photos },
    { data: members },
    { data: locRows },
    { data: site },
    { data: teams },
  ] = await Promise.all([
    db
      .from("attendance")
      .select("*, profiles!attendance_user_id_fkey(full_name, email)")
      .eq("project_id", id)
      .or(`check_in_at.gte.${dayStart},check_out_at.is.null,check_out_at.gte.${dayStart}`)
      .order("check_in_at")
      .returns<AttendanceWithName[]>(),
    db.from("location_progress").select("*").eq("project_id", id).returns<LocationProgress[]>(),
    db
      .from("tasks")
      .select("id, title, status, due_date, completed_at, assignee_id, team_id, location_id")
      .eq("project_id", id)
      .returns<ProgressTask[]>(),
    db
      .from("tasks")
      .select("*")
      .eq("project_id", id)
      .eq("status", "done")
      .not("photo_path", "is", null)
      .order("completed_at", { ascending: false })
      .limit(3)
      .returns<Task[]>(),
    db
      .from("project_members")
      .select("user_id, team_id, profiles(full_name, email)")
      .eq("project_id", id)
      .returns<Member[]>(),
    db.from("locations").select("*").eq("project_id", id).returns<LocationRow[]>(),
    db.from("projects").select("name, radius_m").eq("id", id).maybeSingle<Pick<Project, "name" | "radius_m">>(),
    db.from("teams").select("*").eq("project_id", id).returns<Team[]>(),
  ]);

  // Hours per worker today (shifts that started before midnight are counted from midnight).
  const now = Date.now();
  const perWorker = new Map<string, { name: string; hours: number; onSite: AttendanceWithName | null }>();
  for (const s of shifts ?? []) {
    const name = s.profiles?.full_name || s.profiles?.email || "—";
    const entry = perWorker.get(s.user_id) ?? { name, hours: 0, onSite: null };
    const start = s.check_in_at < dayStart ? dayStart : s.check_in_at;
    entry.hours += hoursBetween(start, s.check_out_at, now);
    if (!s.check_out_at) entry.onSite = s;
    perWorker.set(s.user_id, entry);
  }
  const worked = [...perWorker.entries()]
    .map(([userId, w]) => ({ userId, ...w }))
    .sort((a, b) => Number(!!b.onSite) - Number(!!a.onSite) || b.hours - a.hours);
  const onSite = worked.filter((w) => w.onSite).length;
  const totalHours = worked.reduce((sum, w) => sum + w.hours, 0);

  const tasks = allTasks ?? [];
  const late = findDelays(tasks, today);
  const dueToday = tasks.filter((x) => x.status === "open" && x.due_date === today);
  const doneToday = tasks.filter((x) => x.status === "done" && x.completed_at && x.completed_at >= dayStart).length;
  const doneTasks = tasks.filter((x) => x.status === "done").length;
  const overallPct = tasks.length ? Math.round((doneTasks / tasks.length) * 100) : 0;
  const crew = members?.length ?? 0;
  const presence = crew ? Math.min(100, Math.round((onSite / crew) * 100)) : 0;

  const ruleFlags = buildExceptions({
    shifts: (shifts ?? []).map((s) => ({
      id: s.id,
      worker: s.profiles?.full_name || s.profiles?.email || "—",
      checkInAt: s.check_in_at,
      checkOutAt: s.check_out_at,
      checkInDistanceM: s.check_in_distance_m,
      editedAt: s.edited_at,
    })),
    radiusM: site?.radius_m ?? 0,
    overdueTasks: late.length,
    now,
    dayStartIso: dayStart,
  });
  const exceptions = triageExceptions(ruleFlags);

  const nameOf = (uid: string | null) => {
    const p = members?.find((m) => m.user_id === uid)?.profiles;
    return p?.full_name || p?.email || "—";
  };
  const urgent = [...late, ...dueToday.map((task) => ({ task, daysLate: 0 }))].map(({ task, daysLate }) => ({
    id: task.id,
    title: task.title,
    daysLate,
    dueDate: task.due_date,
    where: locationPath(locRows ?? [], task.location_id),
    who: task.assignee_id
      ? nameOf(task.assignee_id)
      : task.team_id
        ? (teams?.find((x) => x.id === task.team_id)?.name ?? "")
        : t("everyone"),
  }));

  return (
    <>
      <Hero name={profile.full_name} project={site?.name}>
        <HeroBadge title={t("hero.present", { onSite, crew })} note={t("hero.teams", { count: teams?.length ?? 0 })} />
      </Hero>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-6">
        <Kpi label={t("kpi.openNow")} value={String(late.length + dueToday.length)} icon="fact_check">
          <span className="flex flex-wrap justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-full bg-accent" />
              {t("kpi.dueToday", { count: dueToday.length })}
            </span>
            <span className={`flex items-center gap-1.5 ${late.length ? "text-alert" : ""}`}>
              <span aria-hidden className="size-2.5 rounded-full bg-alert" />
              {t("kpi.late", { count: late.length })}
            </span>
          </span>
        </Kpi>
        <Kpi label={t("kpi.donePhoto")} value={String(doneToday)} icon="add_a_photo" tone="go">
          {t("kpi.doneTotal", { count: doneTasks })}
        </Kpi>
        <Kpi label={t("onSiteNow")} value={String(onSite)} suffix={`/ ${crew}`} icon="groups">
          <Bar pct={presence} tone="accent" />
          <span className="mt-1.5 flex justify-between">
            <span>{t("kpi.presence", { pct: presence })}</span>
            <span>
              {t("totalHoursToday")}: {totalHours.toFixed(1)}
            </span>
          </span>
        </Kpi>
        <Kpi label={t("overall")} value={`${overallPct}%`} icon="engineering">
          {t("board.closedOf", { done: doneTasks, total: tasks.length })}
        </Kpi>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          <DelayAlerts items={urgent} projectId={id} />
          <AreaProgress rows={flattenTree(progress ?? []).filter((l) => l.depth <= 1)}>
            <Link href={`${base}/reports`} className="flex min-h-12 items-center text-sm font-semibold text-accent-strong underline-offset-4 hover:underline">
              {t("nav.reports")}
            </Link>
          </AreaProgress>
          <ExceptionsQueue items={exceptions} projectId={id} />
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-4">
          <section aria-labelledby="quick-title" className="rounded-xl bg-navy p-5 text-white shadow-md">
            <h2 id="quick-title" className="mb-4 flex items-center gap-2 border-b border-white/15 pb-3 text-lg font-semibold">
              <Icon name="bolt" className="size-[22px] text-accent" />
              {t("quick.title")}
            </h2>
            <div className="space-y-3">
              <Link href={`${base}/tasks/new?priority=3`} className="btn-primary w-full">
                <Icon name="add_circle" className="size-[22px]" />
                {t("quick.urgentTask")}
              </Link>
              <Link href={`${base}/reports#report-title`} className="btn w-full bg-white/10 text-white hover:bg-white/20">
                <Icon name="assignment" className="text-accent" />
                {t("report.generate")}
              </Link>
              <Link href={`${base}/attendance`} className="btn w-full bg-white/10 text-white hover:bg-white/20">
                <Icon name="schedule" className="text-accent" />
                {t("fixAttendance")}
              </Link>
            </div>
          </section>

          <section aria-labelledby="feed-title" className="card space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 id="feed-title" className="flex items-center gap-2 text-lg font-semibold">
                <Icon name="camera_indoor" className="size-[22px] text-accent" />
                {t("gallery")}
              </h2>
              <RealtimeRefresher projectId={id} label={t("live")} />
            </div>
            {!photos?.length ? (
              <p className="text-muted">{t("noPhotos")}</p>
            ) : (
              <ul className="space-y-4">
                {photos.map((p) => (
                  <li key={p.id} className="space-y-2 rounded-xl bg-tint p-2.5">
                    <div className="relative h-44 overflow-hidden rounded-lg bg-tint-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoUrl(p.id)} alt={p.title} loading="lazy" className="size-full object-cover" />
                      <span className="absolute bottom-2 start-2 rounded bg-navy-deep/85 px-2 py-0.5 text-xs font-medium text-white">
                        {formatDateTime(p.completed_at, locale)}
                      </span>
                    </div>
                    <p className="font-semibold">
                      <bdi>{p.title}</bdi>
                    </p>
                    <p className="flex items-center gap-1 text-sm text-muted">
                      <Icon name="person" className="size-4" /> {nameOf(p.completed_by)}
                    </p>
                    <a
                      href={photoUrl(p.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${t("quick.openPhoto")}: ${p.title}`}
                      className="btn w-full bg-white text-sm shadow-sm hover:bg-tint-2"
                    >
                      <Icon name="fullscreen" className="size-[18px] text-accent-strong" />
                      {t("quick.openPhoto")}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="onsite-title" className="card">
            <h2 id="onsite-title" className="h2">
              <Icon name="groups" className="size-[22px] text-accent" />
              {t("hoursToday")}
            </h2>
            {worked.length === 0 ? (
              <p className="text-muted">{t("nobodyOnSite")}</p>
            ) : (
              <ul className="divide-y divide-stone-200">
                {worked.map((w) => (
                  <li key={w.userId} className="flex items-center gap-3 py-2.5">
                    <span aria-hidden className={`size-2.5 rounded-full ${w.onSite ? "bg-go" : "bg-stone-300"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{w.name}</span>
                      {w.onSite && (
                        <span className="block text-xs text-muted">
                          {t("onSiteNow")} · {formatTime(w.onSite.check_in_at, locale)}
                          {w.onSite.check_in_distance_m != null && ` · ${t("distance", { m: w.onSite.check_in_distance_m })}`}
                        </span>
                      )}
                    </span>
                    <span className="text-sm font-semibold tabular-nums">{t("hours", { h: w.hours.toFixed(1) })}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
