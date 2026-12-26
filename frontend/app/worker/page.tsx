import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import BottomNav from "@/components/worker/BottomNav";
import CheckInPanel from "@/components/worker/CheckInPanel";
import PendingSync from "@/components/worker/PendingSync";
import TaskCard from "@/components/worker/TaskCard";
import { requireRole } from "@/lib/auth";
import { locationParts } from "@/lib/locations";
import { photoUrl } from "@/lib/neon/photos";
import { formatTime, localDateString } from "@/lib/time";
import type { Attendance, LocationRow, Project, Task } from "@/lib/types";

type Membership = { project_id: string; projects: Project | null };

export default async function WorkerHome({ searchParams }: { searchParams: Promise<{ project?: string; tab?: string }> }) {
  const { db, profile } = await requireRole("worker");
  const t = await getTranslations("worker");
  const locale = await getLocale();
  const { project: projectParam, tab: tabParam } = await searchParams;

  const { data: memberships } = await db
    .from("project_members")
    .select("project_id, projects(id, owner_id, name, address, lat, lng, radius_m)")
    .eq("user_id", profile.id)
    .returns<Membership[]>();
  const projects = (memberships ?? []).map((m) => m.projects).filter((p): p is Project => !!p);

  const { data: openShift } = await db
    .from("attendance")
    .select("*")
    .eq("user_id", profile.id)
    .is("check_out_at", null)
    .maybeSingle<Attendance>();

  const project =
    projects.find((p) => p.id === projectParam) ??
    projects.find((p) => p.id === openShift?.project_id) ??
    projects[0];

  const today = localDateString();
  let tasks: Task[] = [];
  let locations: LocationRow[] = [];
  if (project) {
    const [{ data: taskRows }, { data: locRows }] = await Promise.all([
      db
        .from("tasks")
        .select("*")
        .eq("project_id", project.id)
        .lte("due_date", today)
        .order("status")
        .order("due_date")
        .order("created_at")
        .returns<Task[]>(),
      db.from("locations").select("*").eq("project_id", project.id).returns<LocationRow[]>(),
    ]);
    // Today's tasks + older tasks that are still open.
    tasks = (taskRows ?? []).filter((task) => task.due_date === today || task.status === "open");
    locations = locRows ?? [];
  }
  // Open tasks first (oldest first), finished ones below: the worker sees what is left to do.
  tasks.sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || a.due_date.localeCompare(b.due_date));
  const done = tasks.filter((task) => task.status === "done").length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  const TABS = ["all", "open", "done", "videos"] as const;
  const tab = TABS.find((x) => x === tabParam) ?? "all";
  const inTab = (x: (typeof TABS)[number]) =>
    tasks.filter((task) => x === "all" || (x === "videos" ? !!task.video_url : task.status === x));
  const shown = inTab(tab);
  const tabHref = (x: string) => {
    const query = new URLSearchParams({ ...(projectParam ? { project: projectParam } : {}), ...(x === "all" ? {} : { tab: x }) }).toString();
    return query ? `/worker?${query}` : "/worker";
  };

  return (
    <>
      <Header home="/worker" name={profile.full_name} />
      <main id="main" tabIndex={-1} className="mx-auto max-w-lg space-y-4 p-4 pb-8">
        <section className="relative overflow-hidden rounded-xl bg-navy p-5 text-white shadow-md">
          <div aria-hidden className="absolute -bottom-16 -start-10 size-48 rounded-full bg-accent/15 blur-2xl" />
          <p className="relative text-sm font-semibold text-on-navy">
            {new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${today}T00:00:00Z`))}
          </p>
          <h1 className="relative mt-1 text-2xl font-bold">{t("hello", { name: profile.full_name || profile.email || "" })}</h1>
          {project && (
            <p className="relative mt-3 flex items-center gap-2 rounded-lg bg-white/10 p-3 font-medium">
              <Icon name="domain" className="text-accent" />
              <bdi>{project.name}</bdi>
            </p>
          )}
        </section>

        {!project ? (
          <div className="card text-lg leading-8">{t("noProject")}</div>
        ) : (
          <>
            {projects.length > 1 && (
              <nav className="flex gap-2 overflow-x-auto pb-1" aria-label={t("project")}>
                {projects.map((p) => (
                  <Link
                    key={p.id}
                    href={`/worker?project=${p.id}`}
                    className={`btn shrink-0 ${p.id === project.id ? "bg-navy text-white" : "bg-white shadow-sm"}`}
                  >
                    {p.name}
                  </Link>
                ))}
              </nav>
            )}

            <PendingSync />

            <CheckInPanel
              userId={profile.id}
              projectId={project.id}
              address={project.address}
              site={{ lat: project.lat, lng: project.lng, radiusM: project.radius_m }}
              openShift={openShift ? { projectId: openShift.project_id, checkInAt: openShift.check_in_at } : null}
              otherProjectName={
                openShift && openShift.project_id !== project.id
                  ? (projects.find((p) => p.id === openShift.project_id)?.name ?? "")
                  : null
              }
            />

            <section aria-labelledby="today-tasks" className="space-y-3">
              <div>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h2 id="today-tasks" className="text-2xl font-bold">
                    {tab === "videos" ? t("nav.videos") : t("todayTasks")}
                  </h2>
                  {tasks.length > 0 && <span className="text-lg font-bold tabular-nums">{t("doneCount", { done, total: tasks.length })}</span>}
                </div>
                {tasks.length > 0 && (
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                    aria-label={t("todayTasks")}
                    className="h-4 overflow-hidden rounded-full bg-tint-4"
                  >
                    <div className={`h-full rounded-full ${pct === 100 ? "bg-green-700" : "bg-accent"}`} style={{ width: `${pct}%` }} />
                  </div>
                )}
              </div>
              {tasks.length > 0 && (
                <nav aria-label={t("todayTasks")} className="grid grid-cols-3 rounded-lg bg-tint-2 p-1">
                  {(["all", "open", "done"] as const).map((x) => (
                    <Link
                      key={x}
                      href={tabHref(x)}
                      aria-current={tab === x ? "true" : undefined}
                      className={`flex min-h-12 items-center justify-center rounded-md text-center font-semibold ${tab === x ? "bg-white shadow-sm" : "text-muted"}`}
                    >
                      {t(`tabs.${x}`)} ({inTab(x).length})
                    </Link>
                  ))}
                </nav>
              )}
              {shown.length === 0 ? (
                <div className="card text-center text-lg text-stone-700">{t(tasks.length ? "noneHere" : "noTasks")}</div>
              ) : (
                <ul className="space-y-3">
                  {shown.map((task) => (
                    <li key={task.id}>
                      <TaskCard
                        id={task.id}
                        title={task.title}
                        parts={locationParts(locations, task.location_id)}
                        hasVideo={!!task.video_url}
                        done={task.status === "done"}
                        doneAt={task.completed_at ? formatTime(task.completed_at, locale) : null}
                        photo={task.photo_path ? photoUrl(task.id) : null}
                        overdueDate={task.status !== "done" && task.due_date < today ? new Date(task.due_date).toLocaleDateString(locale) : null}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
      <BottomNav active={tab === "videos" ? "videos" : "tasks"} />
    </>
  );
}
