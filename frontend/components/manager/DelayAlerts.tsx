import Link from "next/link";
import { getTranslations } from "next-intl/server";

export type DelayAlert = { id: string; title: string; daysLate: number; dueDate: string; where: string; who: string };

const SHOWN = 10;

/** Overdue open tasks, the longest overdue first. Shows nothing when everything is on time. */
export default async function DelayAlerts({ items, projectId }: { items: DelayAlert[]; projectId: string }) {
  if (!items.length) return null;
  const t = await getTranslations("manager.delays");
  return (
    <section aria-labelledby="delays-title" className="card border-2 border-red-700">
      <h2 id="delays-title" className="h2">
        ⏰ {t("title")} <span className="tabular-nums">({items.length})</span>
      </h2>
      <ul className="divide-y divide-stone-200">
        {items.slice(0, SHOWN).map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
            <span className="min-w-0 basis-full sm:flex-1 sm:basis-0">
              <span className="block font-semibold">
                <bdi>{item.title}</bdi>
              </span>
              <span className="block text-sm text-stone-700">
                {[item.where, item.who].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="text-sm font-bold text-red-800">{t("daysLate", { days: item.daysLate })}</span>
            <Link
              href={`/manager/projects/${projectId}/tasks?date=${item.dueDate}`}
              className="btn-ghost min-h-12 text-sm"
              aria-label={t("openTask", { title: item.title })}
            >
              {t("open")}
            </Link>
          </li>
        ))}
      </ul>
      {items.length > SHOWN && <p className="mt-2 text-sm text-stone-700">{t("more", { count: items.length - SHOWN })}</p>}
    </section>
  );
}
