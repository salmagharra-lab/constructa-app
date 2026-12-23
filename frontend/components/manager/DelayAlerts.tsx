import Link from "next/link";
import { getTranslations } from "next-intl/server";
import Icon from "@/components/Icon";
import { shortId } from "@/lib/board";

/** daysLate 0 = due today. */
export type DelayAlert = { id: string; title: string; daysLate: number; dueDate: string; where: string; who: string };

const SHOWN = 6;

/** Open tasks that need attention: overdue first (the longest overdue on top), then today's. */
export default async function DelayAlerts({ items, projectId }: { items: DelayAlert[]; projectId: string }) {
  const t = await getTranslations("manager.delays");
  const tb = await getTranslations("manager.board");
  const board = `/manager/projects/${projectId}/tasks`;
  const late = items.filter((i) => i.daysLate > 0).length;
  return (
    <section aria-labelledby="delays-title" className="overflow-hidden rounded-xl bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 bg-tint p-4">
        <span aria-hidden className={`size-3 rounded-full ${late ? "bg-alert" : "bg-go"}`} />
        <h2 id="delays-title" className="text-lg font-semibold">
          {t("urgentTitle")}
        </h2>
        {late > 0 && <span className="chip bg-alert-soft text-alert-strong">{t("lateCount", { count: late })}</span>}
        <Link href={board} className="ms-auto flex min-h-12 items-center rounded-lg px-2 text-sm font-semibold text-accent-strong underline-offset-4 hover:underline">
          {t("viewAll")}
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 p-5 font-semibold text-go-strong">
          <Icon name="check_circle" /> {t("nothing")}
        </p>
      ) : (
        <ul className="space-y-3 p-4">
          {items.slice(0, SHOWN).map((item) => (
            <li key={item.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-2 overflow-hidden rounded-xl bg-tint p-4 ps-6">
              <span aria-hidden className={`absolute inset-y-0 start-0 w-1.5 ${item.daysLate ? "bg-alert" : "bg-accent"}`} />
              <div className="min-w-0 flex-1 basis-64 space-y-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span dir="ltr" className="rounded bg-navy-deep px-2 py-0.5 text-xs font-bold text-white">
                    {shortId(item.id)}
                  </span>
                  <span
                    className={`flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold ${
                      item.daysLate ? "bg-alert-soft text-alert-strong" : "bg-accent-soft text-accent-strong"
                    }`}
                  >
                    <Icon name={item.daysLate ? "warning" : "schedule"} className="size-3.5" />
                    {item.daysLate ? t("daysLate", { days: item.daysLate }) : tb("dueToday")}
                  </span>
                </p>
                <h3 className="font-semibold">
                  <bdi>{item.title}</bdi>
                </h3>
                <p className="flex flex-wrap gap-x-4 text-sm text-muted">
                  {item.where && (
                    <span className="flex items-center gap-1">
                      <Icon name="location_on" className="size-4 text-accent-strong" />
                      <bdi>{item.where}</bdi>
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Icon name="engineering" className="size-4" />
                    <bdi>{item.who}</bdi>
                  </span>
                </p>
              </div>
              <Link
                href={`${board}?date=${item.dueDate}`}
                className={`${item.daysLate ? "btn-primary" : "btn bg-white shadow-sm hover:bg-tint-2"} text-sm`}
                aria-label={t("openTask", { title: item.title })}
              >
                <Icon name="visibility" className="size-[18px]" />
                {t("open")}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {items.length > SHOWN && <p className="px-4 pb-4 text-sm font-medium text-muted">{t("moreOpen", { count: items.length - SHOWN })}</p>}
    </section>
  );
}
