"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const CHECK_EVERY_MS = 5000;
const HOURS_EVERY_MS = 60000;

/** Re-renders the server page a few seconds after attendance or tasks of the project change. */
export default function RealtimeRefresher({ projectId, label }: { projectId: string; label: string }) {
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    let checking = false;
    let last: string | null = null;

    async function check() {
      if (checking || document.hidden) return; // a background tab doesn't keep the database awake
      checking = true;
      try {
        const res = await fetch(`/api/projects/${projectId}/version`, { cache: "no-store" });
        if (!res.ok || !alive) return;
        const { version } = (await res.json()) as { version: string };
        if (last !== null && version !== last) router.refresh();
        last = version;
      } catch {
        // No reception: try again on the next tick.
      } finally {
        checking = false;
      }
    }

    void check();
    const poll = setInterval(check, CHECK_EVERY_MS);
    // Also refresh hours every minute.
    const hours = setInterval(() => !document.hidden && router.refresh(), HOURS_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      clearInterval(poll);
      clearInterval(hours);
      document.removeEventListener("visibilitychange", check);
    };
  }, [projectId, router]);

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">
      <span className="size-2 animate-pulse rounded-full bg-green-600" aria-hidden />
      {label}
    </span>
  );
}
