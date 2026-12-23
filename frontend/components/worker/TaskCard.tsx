"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import Icon from "@/components/Icon";
import type { LocationKind } from "@/lib/types";
import { usePending } from "./usePending";

type Props = {
  id: string;
  title: string;
  parts: { kind: LocationKind; name: string }[];
  hasVideo: boolean;
  done: boolean;
  doneAt: string | null;
  photo: string | null;
  overdueDate: string | null;
};

/** One task in the daily list: coloured edge, status with a word, the place, and one big action. */
export default function TaskCard({ id, title, parts, hasVideo, done, doneAt, photo, overdueDate }: Props) {
  const t = useTranslations("task");
  const tk = useTranslations("kinds");
  const pending = usePending().some((p) => p.taskId === id) && !done;

  const look = done
    ? { edge: "bg-go", chip: "bg-go-soft text-go-strong", icon: "check_circle" as const, label: doneAt ? t("completedAt", { time: doneAt }) : t("completed") }
    : pending
      ? { edge: "bg-amber-600", chip: "bg-amber-100 text-amber-900", icon: "cloud_sync" as const, label: t("pendingSync") }
      : overdueDate
        ? { edge: "bg-alert", chip: "bg-alert-soft text-alert-strong", icon: "warning" as const, label: `${t("overdue")} · ${overdueDate}` }
        : { edge: "bg-accent", chip: "bg-accent-soft text-accent-strong", icon: "schedule" as const, label: t("statusOpen") };

  return (
    <Link href={`/worker/tasks/${id}`} className="relative block space-y-3 overflow-hidden rounded-xl bg-white p-4 ps-6 shadow-md active:scale-[0.99]">
      <span aria-hidden className={`absolute inset-y-0 start-0 w-1.5 ${look.edge}`} />
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${look.chip}`}>
        <Icon name={look.icon} className="size-4" />
        {look.label}
      </span>
      <span className="block text-xl font-bold leading-snug">
        <bdi>{title}</bdi>
      </span>
      {parts.length > 0 && (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-tint px-3 py-2 text-sm font-semibold text-navy-soft">
          <span className="sr-only">{t("location")}:</span>
          <Icon name="location_on" className="size-4 text-accent-strong" />
          {parts.map((p, i) => (
            <span key={i} className="flex items-center gap-2">
              {i > 0 && <Icon name="chevron_right" className="size-4 text-stone-400 rtl:rotate-180" />}
              <span>
                {tk(p.kind)} <bdi>{p.name}</bdi>
              </span>
            </span>
          ))}
        </span>
      )}
      {hasVideo && !done && (
        <span className="flex items-center gap-2 rounded-md bg-tint-3 px-3 py-2 text-sm font-semibold">
          <Icon name="smart_display" className="text-accent-strong" />
          {t("video")}
        </span>
      )}
      {done && photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" loading="lazy" className="h-28 w-full rounded-lg object-cover" />
      ) : (
        !done && (
          <span className="btn-primary min-h-14 w-full text-lg">
            {t("openAndReport")}
            <Icon name="arrow_back" className="size-5 ltr:rotate-180" />
          </span>
        )
      )}
    </Link>
  );
}
