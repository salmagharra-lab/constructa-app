"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { LocationKind } from "@/lib/types";
import { usePending } from "./usePending";

type Props = {
  id: string;
  title: string;
  parts: { kind: LocationKind; name: string }[];
  hasVideo: boolean;
  done: boolean;
  overdueDate: string | null;
};

/** One task in the daily list: a big status icon, the structured location and a visual status. */
export default function TaskCard({ id, title, parts, hasVideo, done, overdueDate }: Props) {
  const t = useTranslations("task");
  const tk = useTranslations("kinds");
  const pending = usePending().some((p) => p.taskId === id) && !done;

  const tone = done
    ? "border-green-700 bg-green-50"
    : pending
      ? "border-amber-600 bg-amber-50"
      : overdueDate
        ? "border-red-700 bg-white"
        : "border-stone-400 bg-white";

  return (
    <Link href={`/worker/tasks/${id}`} className={`flex min-h-24 items-center gap-4 rounded-2xl border-2 p-4 shadow-sm active:scale-[0.99] ${tone}`}>
      <span
        aria-hidden
        className={`grid size-14 shrink-0 place-items-center rounded-full text-3xl font-bold ${
          done ? "bg-green-700 text-white" : pending ? "bg-amber-600 text-white" : "border-4 border-stone-500 text-stone-500"
        }`}
      >
        {done ? "✓" : pending ? "⏳" : ""}
      </span>
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className={`block text-xl font-bold leading-snug ${done ? "text-green-900" : "text-stone-900"}`}>{title}</span>
        {parts.length > 0 && (
          <span className="flex flex-wrap items-center gap-1.5" aria-label={t("location")}>
            <span aria-hidden>📍</span>
            {parts.map((p, i) => (
              <span key={i} className="rounded-lg bg-stone-200 px-2 py-0.5 text-sm font-semibold text-stone-900">
                {tk(p.kind)} {p.name}
              </span>
            ))}
          </span>
        )}
        <span className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${
              done
                ? "bg-green-700 text-white"
                : pending
                  ? "bg-amber-600 text-white"
                  : overdueDate
                    ? "bg-red-700 text-white"
                    : "bg-blue-700 text-white"
            }`}
          >
            {done ? t("completed") : pending ? `⏳ ${t("pendingSync")}` : overdueDate ? `${t("overdue")} · ${overdueDate}` : t("statusOpen")}
          </span>
          {hasVideo && <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-sm font-semibold text-stone-900">▶ {t("video")}</span>}
        </span>
      </span>
      <span aria-hidden className="text-3xl text-stone-500 rtl:rotate-180">
        ›
      </span>
    </Link>
  );
}
