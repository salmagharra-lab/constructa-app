"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import Icon from "@/components/Icon";
import { generateDailyReport, type DailyReport as Report } from "@/app/manager/report-actions";

/** "Generate daily report": the numbers come from the database, the text (optional) from the AI. */
export default function DailyReport({ projectId }: { projectId: string }) {
  const t = useTranslations("manager.report");
  const [report, setReport] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  function generate() {
    start(async () => {
      setFailed(false);
      try {
        const next = await generateDailyReport(projectId);
        setReport(next);
        setFailed(!next);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <section aria-labelledby="report-title" className="card space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="report-title" className="flex scroll-mt-28 items-center gap-2 text-lg font-semibold">
          <Icon name="assignment" className="size-[22px] text-accent" />
          {t("title")}
        </h2>
        <button type="button" className="btn-primary ms-auto" onClick={generate} disabled={pending}>
          {pending ? t("working") : t("generate")}
        </button>
      </div>

      <div aria-live="polite" className="space-y-3">
        {failed && <p className="font-semibold text-red-800">{t("error")}</p>}
        {report && <ReportBody report={report} />}
      </div>
    </section>
  );
}

function ReportBody({ report: { facts, narrative } }: { report: Report }) {
  const t = useTranslations("manager.report");
  const numbers = [
    { label: t("completed"), value: String(facts.completedToday.count) },
    { label: t("pending"), value: String(facts.pending.count) },
    { label: t("overdue"), value: String(facts.overdue.count) },
    { label: t("progress"), value: `${facts.progress.percent}%` },
    { label: t("workers"), value: String(facts.attendance.workers) },
    { label: t("hours"), value: facts.attendance.hours.toFixed(1) },
  ];
  return (
    <>
      <p className="text-sm text-stone-700">{t("for", { date: facts.date })}</p>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {numbers.map((n) => (
          <div key={n.label} className="rounded-xl bg-tint p-3">
            <dt className="text-sm font-bold text-stone-700">{n.label}</dt>
            <dd className="text-2xl font-extrabold tabular-nums">{n.value}</dd>
          </div>
        ))}
      </dl>

      <TitleList title={t("completed")} items={facts.completedToday.titles} total={facts.completedToday.count} />
      <TitleList title={t("pending")} items={facts.pending.titles} total={facts.pending.count} />

      {narrative.status === "ok" ? (
        <div className="space-y-2 rounded-xl bg-tint-3 p-4">
          <h3 className="font-bold">{t("aiSummary")}</h3>
          <p className="leading-7" dir="auto">
            {narrative.value.summary}
          </p>
          <TextList title={t("highlights")} items={narrative.value.highlights} />
          <TextList title={t("attention")} items={narrative.value.attention} />
          <p className="text-sm text-stone-700">{t("aiNotice")}</p>
        </div>
      ) : (
        <p className="text-sm text-stone-700">{t(`status.${narrative.status}`)}</p>
      )}
    </>
  );
}

function TitleList({ title, items, total }: { title: string; items: string[]; total: number }) {
  const t = useTranslations("manager.report");
  if (!items.length) return null;
  return (
    <div>
      <h3 className="font-bold">{title}</h3>
      <ul className="list-inside list-disc text-sm">
        {items.map((item, i) => (
          <li key={i}>
            <bdi>{item}</bdi>
          </li>
        ))}
      </ul>
      {total > items.length && <p className="text-sm text-stone-700">{t("more", { count: total - items.length })}</p>}
    </div>
  );
}

function TextList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="font-semibold">{title}</h4>
      <ul className="list-inside list-disc">
        {items.map((item, i) => (
          <li key={i}>
            <bdi>{item}</bdi>
          </li>
        ))}
      </ul>
    </div>
  );
}
