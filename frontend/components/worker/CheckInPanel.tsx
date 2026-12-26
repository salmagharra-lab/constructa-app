"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import Icon from "@/components/Icon";
import type { IconName } from "@/components/iconPaths";
import { checkIn as sendCheckIn, checkOut as sendCheckOut } from "@/app/worker/actions";
import { distanceMeters } from "@/lib/geo";
import { acceptLocationNotice, hasAcceptedLocationNotice } from "@/lib/privacy";
import { formatTime, hoursBetween } from "@/lib/time";
import LocationNotice from "./LocationNotice";
import { useOnline, usePending } from "./usePending";

type Props = {
  userId: string;
  projectId: string;
  address: string | null;
  site: { lat: number; lng: number; radiusM: number };
  openShift: { projectId: string; checkInAt: string } | null;
  otherProjectName: string | null;
};

// Where the worker is relative to the site radius. Display only: the database decides check-in.
type Zone = { state: "unknown" } | { state: "measuring" } | { state: "inside" | "outside"; distance: number };

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject({ code: 2 });
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 30000,
    });
  });
}

export default function CheckInPanel({ userId, projectId, address, site, openShift, otherProjectName }: Props) {
  const t = useTranslations("worker");
  const tp = useTranslations("privacy");
  const locale = useLocale();
  const router = useRouter();
  const online = useOnline();
  const pendingCount = usePending().length;
  const [busy, setBusy] = useState<null | "locating" | "sending">(null);
  const [error, setError] = useState<string | null>(null);
  const [zone, setZone] = useState<Zone>({ state: "unknown" });
  const [now, setNow] = useState(() => Date.now());
  // The GPS action waiting for the worker's answer to the location notice.
  const [asking, setAsking] = useState<null | "checkIn" | "measure">(null);
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    if (!openShift) return;
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, [openShift]);

  const measure = useCallback(async () => {
    setZone({ state: "measuring" });
    setError(null);
    try {
      const pos = await getPosition();
      const distance = distanceMeters({ lat: pos.coords.latitude, lng: pos.coords.longitude }, site);
      setZone({ state: distance <= site.radiusM ? "inside" : "outside", distance });
    } catch (e) {
      setZone({ state: "unknown" });
      setError((e as GeolocationPositionError)?.code === 1 ? t("locationDenied") : t("locationUnavailable"));
    }
  }, [site, t]);

  function explain(code: string, detail?: string) {
    switch (code) {
      case "outside_radius":
        return t("outsideRadius", { distance: detail ?? "?" });
      case "already_checked_in":
        return t("alreadyCheckedIn");
      case "not_checked_in":
        return t("notCheckedIn");
      default:
        return t("sendError");
    }
  }

  async function checkIn() {
    setError(null);
    setBusy("locating");
    let pos: GeolocationPosition;
    try {
      pos = await getPosition();
    } catch (e) {
      setBusy(null);
      setError((e as GeolocationPositionError)?.code === 1 ? t("locationDenied") : t("locationUnavailable"));
      return;
    }
    setBusy("sending");
    try {
      const res = await sendCheckIn(projectId, pos.coords.latitude, pos.coords.longitude);
      if (res.error !== null) {
        const { error: code, detail } = res;
        if (code === "outside_radius" && detail && !Number.isNaN(Number(detail))) {
          setZone({ state: "outside", distance: Number(detail) });
        }
        setError(explain(code, detail));
      } else router.refresh();
    } catch {
      setError(t("sendError"));
    } finally {
      setBusy(null);
    }
  }

  // The only way to the GPS: no position is requested before the notice was accepted.
  function withLocation(action: "checkIn" | "measure") {
    setDeclined(false);
    if (!hasAcceptedLocationNotice(userId)) return setAsking(action);
    void (action === "checkIn" ? checkIn() : measure());
  }

  function acceptNotice() {
    const action = asking;
    setAsking(null);
    acceptLocationNotice(userId);
    void (action === "checkIn" ? checkIn() : measure());
  }

  function declineNotice() {
    setAsking(null);
    setError(null);
    setDeclined(true);
  }

  async function checkOut() {
    setError(null);
    setBusy("sending");
    try {
      const res = await sendCheckOut();
      if (res.error !== null) setError(explain(res.error));
      else router.refresh();
    } catch {
      setError(t("sendError"));
    } finally {
      setBusy(null);
    }
  }

  const onSite = openShift !== null;
  const hours = openShift ? hoursBetween(openShift.checkInAt, null, now) : 0;
  const clock = `${Math.floor(hours)}:${String(Math.floor((hours % 1) * 60)).padStart(2, "0")}`;

  // One clear status block. Colors always come with an icon and a word, never color alone.
  const status: { tone: string; icon: IconName; label: string; detail: string } = onSite
    ? { tone: "border-green-700 bg-green-50 text-green-950", icon: "check_circle", label: t("statusCheckedIn"), detail: `${t("onSiteSince", { time: formatTime(openShift.checkInAt, locale) })} · ${clock}` }
    : zone.state === "inside"
      ? { tone: "border-green-700 bg-green-50 text-green-950", icon: "location_on", label: t("statusInside"), detail: t("distanceFromSite", { m: zone.distance }) }
      : zone.state === "outside"
        ? { tone: "border-red-700 bg-red-50 text-red-950", icon: "warning", label: t("statusOutside"), detail: t("distanceFromSite", { m: zone.distance }) }
        : zone.state === "measuring"
          ? { tone: "border-stone-300 bg-tint text-ink", icon: "my_location", label: t("gettingLocation"), detail: "" }
          : { tone: "border-stone-300 bg-tint text-ink", icon: "badge", label: t("notOnSite"), detail: "" };

  return (
    <section id="attendance" className="card scroll-mt-20 space-y-4" aria-labelledby="site-name">
      <div>
        <p id="site-name" className="text-xl font-bold">
          {otherProjectName ?? t("nav.attendance")}
        </p>
        {address && !otherProjectName && <p className="text-base text-stone-600">{address}</p>}
      </div>

      <div role="status" className={`flex items-center gap-4 rounded-xl border-2 p-4 ${status.tone}`}>
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-xl bg-white shadow-sm">
          <Icon name={status.icon} className="size-8" />
        </span>
        <div className="min-w-0">
          <p className="text-2xl font-extrabold leading-tight">{status.label}</p>
          {status.detail && <p className="text-lg font-medium">{status.detail}</p>}
        </div>
      </div>

      {(pendingCount > 0 || !online) && (
        <p className="flex flex-wrap gap-2">
          {pendingCount > 0 && (
            <span className="rounded-full bg-amber-600 px-3 py-1 text-sm font-bold text-white">{t("statusPending")} · {pendingCount}</span>
          )}
          {!online && <span className="rounded-full bg-stone-800 px-3 py-1 text-sm font-bold text-white">{t("offlineNow")}</span>}
        </p>
      )}

      {onSite ? (
        <button onClick={checkOut} disabled={busy !== null} className="btn-dark btn-huge">
          <Icon name="stop_circle" className="size-8" />
          {busy ? "…" : t("checkOut")}
        </button>
      ) : (
        <>
          <button onClick={() => withLocation("checkIn")} disabled={busy !== null} className="btn-primary btn-huge">
            <Icon name="location_on" className="size-8" />
            {busy === "locating" ? t("gettingLocation") : busy === "sending" ? "…" : t("checkIn")}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-base text-stone-700">{t("siteRadius", { m: site.radiusM })}</p>
            <button onClick={() => withLocation("measure")} disabled={busy !== null || zone.state === "measuring"} className="btn-ghost min-h-12">
              {t("checkLocation")}
            </button>
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 p-3 text-base font-semibold text-red-900">
          {error}
        </p>
      )}

      {declined && !onSite && (
        <p role="status" className="rounded-xl border-2 border-amber-600 bg-amber-50 p-3 text-base font-semibold text-amber-950">
          {tp("declined")}
        </p>
      )}

      <Link href="/privacy" className="flex min-h-12 items-center justify-center text-sm font-semibold text-muted underline underline-offset-4">
        {tp("link")}
      </Link>

      {asking && <LocationNotice onAccept={acceptNotice} onDecline={declineNotice} />}
    </section>
  );
}
