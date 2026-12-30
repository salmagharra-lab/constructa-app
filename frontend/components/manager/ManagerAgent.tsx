"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { generateSuggestions } from "@/app/manager/assign-actions";
import { runManagerAgent, type ManagerReport } from "@/app/manager/manager-actions";
import Icon from "@/components/Icon";

const AGENTS = ["progress", "report", "assignment"] as const;

/** One brief from the progress, daily report and assignment agents. Nothing is changed by it. */
export default function ManagerAgent({ projectId }: { projectId: string }) {
  const t = useTranslations("manager.agent");
  const [report, setReport] = useState<ManagerReport | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  function run() {
    start(async () => {
      setFailed(false);
      try {
        const next = await runManagerAgent(projectId);
        setReport(next);
        setFailed(!next);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <section aria-labelledby="agent-title" className="card space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="agent-title" className="flex scroll-mt-28 items-center gap-2 text-lg font-semibold">
          <Icon name="analytics" className="size-[22px] text-accent" />
          {t("title")}
        </h2>
        <button type="button" className="btn-primary ms-auto" onClick={run} disabled={pending}>
          {pending ? t("working") : t("run")}
        </button>
      </div>
      <p className="text-sm text-stone-700">{t("hint")}</p>

      <div aria-live="polite" className="space-y-4">
        {failed && <p className="font-semibold text-red-800">{t("error")}</p>}
        {report && <Brief projectId={projectId} report={report} />}
      </div>
    </section>
  );
}

function Brief({ projectId, report: { brief, narrative } }: { projectId: string; report: ManagerReport }) {
  const t = useTranslations("manager.agent");
  const tr = useTranslations("manager.report");
  const ts = useTranslations("manager.suggestions");
  const { progress, attendance, assignment } = brief;

  return (
    <>
      <p className="text-sm text-stone-700">{tr("for", { date: brief.date })}</p>
      <ul className="flex flex-wrap gap-2">
        {AGENTS.map((id) => (
          <li key={id} className="rounded-full bg-tint px-3 py-1 text-sm font-semibold">
            {t(`agents.${id}`)}: {t(`status.${brief.agents[id]}`)}
          </li>
        ))}
      </ul>

      {narrative.status === "ok" ? (
        <div className="space-y-2 rounded-xl bg-tint-3 p-4">
          <h3 className="font-bold">{tr("aiSummary")}</h3>
          <p className="leading-7" dir="auto">
            {narrative.value.summary}
          </p>
          {narrative.value.actions.length > 0 && (
            <>
              <h4 className="font-semibold">{t("actions")}</h4>
              <ul className="list-inside list-disc">
                {narrative.value.actions.map((item, i) => (
                  <li key={i}>
                    <bdi>{item}</bdi>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="text-sm text-stone-700">{tr("aiNotice")}</p>
        </div>
      ) : (
        <p className="text-sm text-stone-700">{tr(`status.${narrative.status}`)}</p>
      )}

      {progress && (
        <div className="space-y-2">
          <h3 className="font-bold">{tr("progress")}</h3>
          <Numbers
            items={[
              [tr("progress"), `${progress.progress.percent}%`],
              [tr("completed"), String(progress.completedToday.count)],
              [tr("pending"), String(progress.pending.count)],
              [tr("overdue"), String(progress.overdue.count)],
            ]}
          />
          <ul className="list-inside list-disc text-sm">
            {progress.overdue.items.map((task, i) => (
              <li key={i}>
                <bdi>{task.title}</bdi> · {t("daysLate", { days: task.daysLate })}
              </li>
            ))}
          </ul>
          <More shown={progress.overdue.items.length} total={progress.overdue.count} />
        </div>
      )}

      {attendance && (
        <div className="space-y-2">
          <h3 className="font-bold">{t("attendance")}</h3>
          <Numbers
            items={[
              [tr("workers"), String(attendance.workers)],
              [t("onSite"), String(attendance.onSite)],
              [tr("hours"), attendance.hours.toFixed(1)],
            ]}
          />
          <ul className="list-inside list-disc text-sm">
            {attendance.exceptions.map((e) => (
              <li key={e.code}>
                {t(`exceptions.${e.code}`)}: {e.count}
              </li>
            ))}
          </ul>
        </div>
      )}

      {assignment && (
        <div className="space-y-2">
          <h3 className="font-bold">{t("assignment")}</h3>
          <Numbers
            items={[
              [t("unassigned"), String(assignment.unassigned)],
              [t("waiting"), String(assignment.waitingApproval)],
            ]}
          />
          {assignment.proposals.length > 0 && (
            <>
              <p className="text-sm text-stone-700">{t("proposalsHint")}</p>
              <ul className="divide-y divide-stone-200">
                {assignment.proposals.map((p, i) => (
                  <li key={i} className="py-2">
                    <span className="block font-semibold">
                      <bdi>{p.title}</bdi> {ts("to")} <bdi>{p.worker}</bdi>
                    </span>
                    <span className="block text-sm text-stone-700">
                      {[
                        ts("load", { tasks: p.facts.openTasks, hours: p.facts.openHours }),
                        p.facts.tradeMatch === true ? ts("tradeMatch") : p.facts.tradeMatch === false ? ts("tradeMismatch") : "",
                        p.facts.onSite ? ts("onSite") : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
              <form action={generateSuggestions}>
                <input type="hidden" name="project_id" value={projectId} />
                <button className="btn-dark">{t("createSuggestions")}</button>
              </form>
            </>
          )}
          {assignment.waitingApproval > 0 && (
            <Link
              href={`/manager/projects/${projectId}/tasks`}
              className="flex min-h-12 items-center text-sm font-semibold text-accent-strong underline underline-offset-4"
            >
              {t("goToApprove")}
            </Link>
          )}
        </div>
      )}

      {brief.missing.length > 0 && (
        <div>
          <h3 className="font-bold">{t("missingTitle")}</h3>
          <ul className="list-inside list-disc text-sm">
            {brief.missing.map((m) => (
              <li key={m.code}>{t(`missing.${m.code}`, { count: m.count ?? 0 })}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Numbers({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-xl bg-tint p-3">
          <dt className="text-sm font-bold text-stone-700">{label}</dt>
          <dd className="text-2xl font-extrabold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function More({ shown, total }: { shown: number; total: number }) {
  const t = useTranslations("manager.report");
  return total > shown ? <p className="text-sm text-stone-700">{t("more", { count: total - shown })}</p> : null;
}
