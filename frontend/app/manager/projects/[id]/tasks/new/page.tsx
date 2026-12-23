import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { createTask } from "@/app/manager/actions";
import ErrorBanner from "@/components/ErrorBanner";
import Icon from "@/components/Icon";
import type { IconName } from "@/components/iconPaths";
import PageHeader from "@/components/manager/PageHeader";
import { requireRole } from "@/lib/auth";
import { loadBoard } from "@/lib/boardData";
import { flattenTree } from "@/lib/locations";
import { localDateString } from "@/lib/time";

function Step({ n, title, icon, children }: { n: number; title: string; icon: IconName; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`step-${n}`} className="card space-y-4">
      <h2 id={`step-${n}`} className="flex items-center gap-3 text-lg font-semibold">
        <span className="grid size-10 place-items-center rounded-lg bg-tint-3 text-navy">
          <Icon name={icon} />
        </span>
        {n}. {title}
      </h2>
      {children}
    </section>
  );
}

export default async function NewTaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; priority?: string; assign?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { db } = await requireRole("manager");
  const t = await getTranslations("manager");
  const tn = await getTranslations("manager.create_task");
  const ts = await getTranslations("manager.suggestions");
  const tt = await getTranslations("task");
  const tc = await getTranslations("common");
  const tk = await getTranslations("kinds");
  const base = `/manager/projects/${id}/tasks`;

  const [{ tasks, locations, teams, members }, planningCheck] = await Promise.all([
    loadBoard(db, id),
    db.from("tasks").select("priority").eq("project_id", id).limit(1), // fails without migration 0005
  ]);
  const planning = !planningCheck.error;
  const trades = [...new Set(tasks.map((x) => x.trade).filter((x): x is string => !!x))].sort();
  const priority = ["1", "2", "3"].includes(sp.priority ?? "") ? sp.priority : "2";
  const optional = <span className="font-normal text-muted">({tc("optional")})</span>;

  return (
    <>
      <ErrorBanner code={sp.error} />
      <PageHeader path={t("board.title")} title={tn("title")} />
      <form action={createTask} className="space-y-6">
        <input type="hidden" name="project_id" value={id} />
        <input type="hidden" name="return_to" value={`${base}/new`} />
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <Step n={1} title={tn("details")} icon="assignment">
              <div>
                <label className="label" htmlFor="task-title">{t("title")}</label>
                <input id="task-title" name="title" required className="input" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="task-due">{t("dueDate")}</label>
                  <input id="task-due" name="due_date" type="date" required defaultValue={localDateString()} className="input" />
                </div>
                {planning && (
                  <div>
                    <label className="label" htmlFor="task-trade">{ts("trade")} {optional}</label>
                    <input id="task-trade" name="trade" maxLength={60} list="trades" className="input" />
                    <datalist id="trades">
                      {trades.map((x) => (
                        <option key={x} value={x} />
                      ))}
                    </datalist>
                  </div>
                )}
              </div>
              {planning && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <fieldset>
                    <legend className="label">{ts("priority")}</legend>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-tint p-1">
                      {[
                        { value: "3", label: ts("high"), on: "has-checked:bg-alert" },
                        { value: "2", label: ts("normal"), on: "has-checked:bg-navy" },
                        { value: "1", label: ts("low"), on: "has-checked:bg-navy-soft" },
                      ].map((p) => (
                        <label
                          key={p.value}
                          className={`flex min-h-11 cursor-pointer items-center justify-center rounded-md text-sm font-semibold has-checked:text-white has-focus-visible:ring-3 has-focus-visible:ring-[#1d4ed8] ${p.on}`}
                        >
                          <input type="radio" name="priority" value={p.value} defaultChecked={priority === p.value} className="sr-only" />
                          {p.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div>
                    <label className="label" htmlFor="task-hours">{ts("hours")} {optional}</label>
                    <input id="task-hours" name="estimated_hours" type="number" min="0.5" max="200" step="0.5" className="input" />
                  </div>
                </div>
              )}
            </Step>

            <Step n={2} title={tn("place")} icon="account_tree">
              <div>
                <label className="label" htmlFor="task-location">{t("location")}</label>
                <select id="task-location" name="location_id" className="input" defaultValue="">
                  <option value="">{t("noLocation")}</option>
                  {flattenTree(locations).map((l) => (
                    <option key={l.id} value={l.id}>
                      {"— ".repeat(l.depth)}
                      {tk(l.kind)} {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <Link href={`/manager/projects/${id}/setup`} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent-strong underline-offset-4 hover:underline">
                <Icon name="add_circle" className="size-4" />
                {t("addLocation")}
              </Link>
            </Step>

            <Step n={3} title={tn("assign")} icon="engineering">
              <div>
                <label className="label" htmlFor="task-assign">{t("assign")}</label>
                <select id="task-assign" name="assign" className="input" defaultValue={sp.assign ?? ""}>
                  <option value="">{t("everyone")}</option>
                  {teams.map((team) => (
                    <option key={team.id} value={`team:${team.id}`}>
                      {t("teamPrefix")} {team.name}
                    </option>
                  ))}
                  {members.map((m) => (
                    <option key={m.user_id} value={`user:${m.user_id}`}>
                      {m.profiles?.full_name || m.profiles?.email}
                    </option>
                  ))}
                </select>
              </div>
            </Step>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <Step n={4} title={tn("steps")} icon="checklist_rtl">
              <div>
                <label className="label" htmlFor="task-instructions">{t("instructions")} {optional}</label>
                <textarea id="task-instructions" name="instructions" rows={7} className="input py-2" aria-describedby="steps-hint" />
                <p id="steps-hint" className="mt-1 text-sm text-muted">{tn("stepsHint")}</p>
              </div>
            </Step>

            <Step n={5} title={tn("video")} icon="videocam">
              <div>
                <label className="label" htmlFor="task-video">{t("videoUrl")} {optional}</label>
                <input id="task-video" name="video_url" type="url" dir="ltr" className="input" placeholder="https://youtu.be/…" />
              </div>
              <p className="flex items-start gap-3 rounded-lg bg-accent-soft/60 p-4 text-sm font-semibold text-[#5c2400]">
                <Icon name="photo_camera" className="size-6" />
                {tt("photoRequired")}
              </p>
            </Step>
          </div>
        </div>

        <div className="card flex flex-wrap items-center justify-end gap-3">
          <Link href={base} className="btn-ghost">{tc("cancel")}</Link>
          <button className="btn-primary grow sm:grow-0 sm:px-10">
            <Icon name="add_task" className="size-[22px]" />
            {tn("submit")}
          </button>
        </div>
      </form>
    </>
  );
}
