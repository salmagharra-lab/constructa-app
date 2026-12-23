import Link from "next/link";
import { getTranslations } from "next-intl/server";
import ErrorBanner from "@/components/ErrorBanner";
import Icon from "@/components/Icon";
import Kpi, { Bar } from "@/components/manager/Kpi";
import PageHeader from "@/components/manager/PageHeader";
import PlanningSetup from "@/components/manager/PlanningSetup";
import { requireRole } from "@/lib/auth";
import { isLate } from "@/lib/board";
import { loadBoard } from "@/lib/boardData";
import { hoursBetween, localDateString, startOfLocalDay } from "@/lib/time";
import type { Attendance } from "@/lib/types";
import { addMember, addTeam, deleteTeam, removeMember, setMemberTeam } from "../../../actions";

export default async function WorkersPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; show?: string }>;
}) {
  const { id } = await params;
  const { error, show } = await searchParams;
  const { db } = await requireRole("manager");
  const t = await getTranslations("manager");
  const tw = await getTranslations("manager.crew");
  const tc = await getTranslations("common");
  const back = `/manager/projects/${id}/workers`;
  const today = localDateString();
  const dayStart = startOfLocalDay(today).toISOString();

  const [{ tasks, teams, members }, { data: shifts }, trades, absences] = await Promise.all([
    loadBoard(db, id),
    db
      .from("attendance")
      .select("*")
      .eq("project_id", id)
      .or(`check_in_at.gte.${dayStart},check_out_at.is.null,check_out_at.gte.${dayStart}`)
      .returns<Attendance[]>(),
    // Migration 0005 adds trades and absences. Without it those parts are hidden.
    db.from("project_members").select("user_id, trade").eq("project_id", id).returns<{ user_id: string; trade: string | null }[]>(),
    db
      .from("worker_unavailability")
      .select("id, user_id, from_date, to_date")
      .eq("project_id", id)
      .order("from_date")
      .returns<{ id: string; user_id: string; from_date: string; to_date: string }[]>(),
  ]);
  const planning = !trades.error && !absences.error;
  const now = Date.now();

  const crew = members
    .map((m) => {
      const mine = tasks.filter((x) => x.assignee_id === m.user_id || (x.status === "done" && x.completed_by === m.user_id));
      const own = (shifts ?? []).filter((s) => s.user_id === m.user_id);
      return {
        id: m.user_id,
        teamId: m.team_id,
        name: m.profiles?.full_name || m.profiles?.email || "—",
        email: m.profiles?.email ?? "",
        trade: trades.data?.find((x) => x.user_id === m.user_id)?.trade ?? null,
        onSite: own.some((s) => !s.check_out_at),
        hours: own.reduce((sum, s) => sum + hoursBetween(s.check_in_at < dayStart ? dayStart : s.check_in_at, s.check_out_at, now), 0),
        total: mine.length,
        done: mine.filter((x) => x.status === "done").length,
        late: mine.filter((x) => isLate(x, today)).length,
      };
    })
    .sort((a, b) => Number(b.onSite) - Number(a.onSite) || a.name.localeCompare(b.name));
  const present = crew.filter((w) => w.onSite).length;
  const shown = show === "onsite" ? crew.filter((w) => w.onSite) : crew;
  const lateTotal = tasks.filter((x) => isLate(x, today)).length;
  const donePct = tasks.length ? Math.round((tasks.filter((x) => x.status === "done").length / tasks.length) * 100) : 0;

  const hidden = (
    <>
      <input type="hidden" name="project_id" value={id} />
      <input type="hidden" name="return_to" value={back} />
    </>
  );

  return (
    <>
      <ErrorBanner code={error} />
      <PageHeader path={t("projects")} title={t("nav.workers")}>
        <Link href={`/manager/projects/${id}/attendance`} className="btn-ghost text-sm">
          <Icon name="schedule" />
          {t("fixAttendance")}
        </Link>
        <a href="#add-worker" className="btn-primary">
          <Icon name="engineering" />
          {t("addWorker")}
        </a>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={t("onSiteNow")} value={String(present)} suffix={`/ ${crew.length}`} icon="groups" />
        <Kpi label={t("overall")} value={`${donePct}%`} icon="analytics">
          <Bar pct={donePct} />
        </Kpi>
        <Kpi label={t("teams")} value={String(teams.length)} icon="engineering" />
        <Kpi label={t("overview.overdue")} value={String(lateTotal)} icon="warning" tone={lateTotal ? "alert" : "navy"} />
      </div>

      <section aria-labelledby="crew-title" className="overflow-hidden rounded-xl bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 p-5">
          <span className="grid size-10 place-items-center rounded-lg bg-accent text-navy">
            <Icon name="engineering" className="size-6" />
          </span>
          <h2 id="crew-title" className="text-lg font-semibold">
            {tw("title")}
          </h2>
          <nav aria-label={tw("title")} className="ms-auto flex rounded-lg bg-tint-2 p-1">
            {[
              { label: t("allWorkers"), count: crew.length, href: back, on: show !== "onsite" },
              { label: t("onSiteNow"), count: present, href: `${back}?show=onsite`, on: show === "onsite" },
            ].map((f) => (
              <Link
                key={f.href}
                href={f.href}
                aria-current={f.on ? "true" : undefined}
                className={`flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${f.on ? "bg-white shadow-sm" : "text-muted"}`}
              >
                {f.label} ({f.count})
              </Link>
            ))}
          </nav>
        </div>
        {shown.length === 0 ? (
          <p className="p-5 pt-0 text-muted">{crew.length ? t("nobodyOnSite") : t("noWorkers")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-sm">
              <thead className="bg-tint-2 text-xs font-bold text-navy-soft">
                <tr>
                  {[t("worker"), tw("presence"), tw("tasks"), tw("done"), tw("late"), t("team"), tw("actions")].map((h) => (
                    <th key={h} scope="col" className="p-4 text-start">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {shown.map((w) => {
                  const pct = w.total ? Math.round((w.done / w.total) * 100) : 0;
                  return (
                    <tr key={w.id}>
                      <th scope="row" className="p-4 text-start">
                        <span className="flex items-center gap-3">
                          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-lg bg-tint-3 text-base font-bold text-navy">
                            {[...w.name][0]}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-semibold"><bdi>{w.name}</bdi></span>
                            <span className="block text-xs font-normal text-muted">{w.trade || <bdi dir="ltr" className="whitespace-nowrap">{w.email}</bdi>}</span>
                          </span>
                        </span>
                      </th>
                      <td className="p-4">
                        <span className={`chip ${w.onSite ? "bg-go-soft text-go-strong" : "bg-tint-2 text-muted"}`}>
                          <span aria-hidden className={`size-2 rounded-full ${w.onSite ? "bg-go" : "bg-stone-400"}`} />
                          {w.onSite ? tw("here") : tw("away")}
                        </span>
                        {w.hours > 0 && <span className="mt-1 block text-xs text-muted">{t("hours", { h: w.hours.toFixed(1) })}</span>}
                      </td>
                      <td className="p-4 font-semibold tabular-nums">{w.total}</td>
                      <td className="w-40 p-4">
                        <span className="mb-1 block font-semibold tabular-nums">
                          {w.done} · {pct}%
                        </span>
                        <Bar pct={pct} />
                      </td>
                      <td className="p-4">
                        {w.late ? <span className="chip bg-alert-soft text-alert-strong">{w.late}</span> : <span className="text-muted">{tw("noLate")}</span>}
                      </td>
                      <td className="p-4">
                        <form action={setMemberTeam} className="flex gap-1">
                          {hidden}
                          <input type="hidden" name="user_id" value={w.id} />
                          <select
                            name="team_id"
                            defaultValue={w.teamId ?? ""}
                            className="min-h-11 rounded-lg border border-stone-400 bg-tint px-2"
                            aria-label={`${t("team")}: ${w.name}`}
                          >
                            <option value="">{t("noTeam")}</option>
                            {teams.map((team) => (
                              <option key={team.id} value={team.id}>
                                {team.name}
                              </option>
                            ))}
                          </select>
                          <button aria-label={`${tc("save")}: ${w.name}`} title={tc("save")} className="grid size-11 place-items-center rounded-lg bg-tint-3 hover:bg-tint-4">
                            <Icon name="save" />
                          </button>
                        </form>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-1">
                          <Link href={`/manager/projects/${id}/tasks/new?assign=user:${w.id}`} className="btn-ghost min-h-11 whitespace-nowrap text-sm">
                            <Icon name="add_task" className="size-[18px]" />
                            {tw("assignTask")}
                          </Link>
                          <form action={removeMember}>
                            {hidden}
                            <input type="hidden" name="user_id" value={w.id} />
                            <button
                              aria-label={`${t("remove")}: ${w.name}`}
                              title={t("remove")}
                              className="grid size-11 place-items-center rounded-lg text-muted hover:bg-alert-soft hover:text-alert-strong"
                            >
                              <Icon name="delete" />
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section id="add-worker" aria-labelledby="add-worker-title" className="card scroll-mt-28">
          <h2 id="add-worker-title" className="h2">
            <Icon name="add_circle" className="size-[22px] text-accent" />
            {t("addWorker")}
          </h2>
          <form action={addMember} className="space-y-3">
            {hidden}
            <div>
              <label className="label" htmlFor="member-email">{t("workerEmail")}</label>
              <input id="member-email" name="email" type="email" required dir="ltr" className="input" aria-describedby="member-email-hint" />
              <p id="member-email-hint" className="mt-1 text-sm text-muted">{t("workerEmailHint")}</p>
            </div>
            <div>
              <label className="label" htmlFor="member-team">{t("team")}</label>
              <select id="member-team" name="team_id" className="input" defaultValue="">
                <option value="">{t("noTeam")}</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn-primary w-full">{t("addWorker")}</button>
          </form>
        </section>

        <section aria-labelledby="teams-title" className="card">
          <h2 id="teams-title" className="h2">
            <Icon name="groups" className="size-[22px] text-accent" />
            {t("teams")}
          </h2>
          <ul className="mb-4 space-y-2">
            {teams.map((team) => (
              <li key={team.id} className="flex items-center gap-2 rounded-lg bg-tint p-2 ps-3">
                <span className="flex-1 font-semibold"><bdi>{team.name}</bdi></span>
                <span className="chip bg-tint-4 text-navy-soft">{tw("members", { count: members.filter((m) => m.team_id === team.id).length })}</span>
                <form action={deleteTeam}>
                  {hidden}
                  <input type="hidden" name="id" value={team.id} />
                  <button aria-label={`${tc("delete")}: ${team.name}`} title={tc("delete")} className="grid size-11 place-items-center rounded-lg text-muted hover:bg-alert-soft hover:text-alert-strong">
                    <Icon name="delete" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
          <form action={addTeam} className="flex gap-2">
            {hidden}
            <input name="name" required className="input" placeholder={t("teamName")} aria-label={t("teamName")} />
            <button className="btn-dark shrink-0">{t("addTeam")}</button>
          </form>
        </section>
      </div>

      {planning && (
        <PlanningSetup
          projectId={id}
          workers={crew.map((w) => ({ userId: w.id, name: w.name, trade: w.trade }))}
          absences={(absences.data ?? []).map((a) => ({ id: a.id, userId: a.user_id, from: a.from_date, to: a.to_date }))}
        />
      )}
    </>
  );
}
