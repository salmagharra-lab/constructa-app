"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { syncPending } from "@/lib/outbox";
import { useOnline, usePending } from "./usePending";

/** Banner for "no connection" and for task closings saved on the device ("pending sync"). Retries on reconnect. */
export default function PendingSync() {
  const t = useTranslations("worker");
  const tc = useTranslations("common");
  const router = useRouter();
  const items = usePending();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  async function run() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const { sent } = await syncPending();
      if (sent > 0) router.refresh();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  // Send automatically when the phone is online and something is waiting (also on reconnect).
  useEffect(() => {
    if (online && items.length > 0) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, items.length]);

  if (online && items.length === 0) return null;

  return (
    <div
      role="status"
      className={`space-y-3 rounded-2xl border-2 p-4 ${online ? "border-amber-600 bg-amber-50" : "border-stone-700 bg-stone-100"}`}
    >
      {!online && (
        <p className="flex items-center gap-2 text-lg font-bold text-stone-900">
          <Icon name="wifi_off" className="size-6" /> {t("offlineNow")}
        </p>
      )}
      {items.length > 0 && (
        <>
          <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-stone-900">
            <span className="rounded-full bg-amber-600 px-3 py-1 text-sm font-bold text-white">{t("statusPending")}</span>
            {t("pendingBanner", { count: items.length })}
          </p>
          <button onClick={run} disabled={busy || !online} className="btn-dark w-full">
            <Icon name="cloud_sync" />
            {busy ? t("syncing") : tc("retry")}
          </button>
        </>
      )}
      {!online && items.length === 0 && <p className="text-base text-stone-800">{t("offlineNote")}</p>}
    </div>
  );
}
