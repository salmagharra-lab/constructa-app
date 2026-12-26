"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import Icon from "@/components/Icon";
import type { IconName } from "@/components/iconPaths";

const POINTS: { key: "why" | "when" | "who"; icon: IconName }[] = [
  { key: "why", icon: "location_on" },
  { key: "when", icon: "my_location" },
  { key: "who", icon: "badge" },
];

/** Explains the location request before the browser asks for it. Esc counts as "not now". */
export default function LocationNotice({ onAccept, onDecline }: { onAccept: () => void; onDecline: () => void }) {
  const t = useTranslations("privacy.notice");
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="location-notice-title"
      onCancel={(e) => {
        e.preventDefault();
        onDecline();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-5 text-start text-ink shadow-xl backdrop:bg-navy/70"
    >
      <h2 id="location-notice-title" className="text-2xl font-extrabold">
        {t("title")}
      </h2>

      <ul className="my-4 space-y-3">
        {POINTS.map(({ key, icon }) => (
          <li key={key} className="flex items-start gap-3">
            <span aria-hidden className="icon-box">
              <Icon name={icon} className="size-6" />
            </span>
            <div>
              <p className="font-bold">{t(`${key}Title`)}</p>
              <p className="leading-6 text-stone-700">{t(key)}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="space-y-3">
        <button type="button" onClick={onAccept} className="btn-primary min-h-16 w-full text-xl">
          {t("accept")}
        </button>
        <button type="button" onClick={onDecline} className="btn-ghost min-h-16 w-full text-xl">
          {t("decline")}
        </button>
        <Link href="/privacy" className="flex min-h-12 items-center justify-center text-sm font-semibold underline underline-offset-4">
          {t("fullPolicy")}
        </Link>
      </div>
    </dialog>
  );
}
