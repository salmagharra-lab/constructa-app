import Link from "next/link";
import { getTranslations } from "next-intl/server";
import Icon from "@/components/Icon";
import type { IconName } from "@/components/iconPaths";
import type { ExceptionItem, ExceptionKind } from "@/lib/exceptions";

const KIND_ICON: Record<ExceptionKind, IconName> = { hours: "schedule", geofence: "location_on", tasks: "assignment" };

/**
 * Separate review queue: hours, site-radius and overdue-task flags. It is only for the manager to
 * look at — it never blocks or reopens a task that was closed on site.
 */
export default async function ExceptionsQueue({ items, projectId }: { items: ExceptionItem[]; projectId: string }) {
  const t = await getTranslations("manager");
  return (
    <section aria-labelledby="exceptions-title" className="card">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h2 id="exceptions-title" className="flex items-center gap-2 text-lg font-semibold">
          <Icon name="flag" className="size-[22px] text-accent" />
          {t("exceptionsTitle")}
        </h2>
        <span
          className={`rounded-full px-3 py-0.5 text-sm font-bold tabular-nums ${items.length ? "bg-accent-soft text-accent-strong" : "bg-green-700 text-white"}`}
        >
          {items.length}
        </span>
        <Link href={`/manager/projects/${projectId}/attendance`} className="btn-ghost ms-auto text-sm">
          {t("fixAttendance")}
        </Link>
      </div>
      <p className="mb-3 text-sm text-stone-700">{t("exceptionsHint")}</p>

      {items.length === 0 ? (
        <p className="flex items-center gap-2 font-semibold text-go-strong">
          <Icon name="check_circle" /> {t("exceptionsNone")}
        </p>
      ) : (
        <ul className="divide-y divide-stone-200">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3 py-2.5">
              <Icon name={KIND_ICON[item.kind]} className="mt-0.5 size-5 text-accent-strong" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-stone-700">
                  {t(`exceptionKind.${item.kind}`)}
                  {item.worker && <span className="font-semibold"> · {item.worker}</span>}
                </p>
                <p className="font-medium text-stone-900">{t(`exception.${item.code}`, item.values)}</p>
                {item.source === "triage_agent" && (
                  <p className="mt-1 inline-block rounded-full bg-stone-800 px-2.5 py-0.5 text-xs font-bold text-white">
                    <span aria-hidden="true">🤖 </span>
                    {t("triageFlag")}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
