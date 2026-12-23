"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import Icon from "@/components/Icon";
import type { Project } from "@/lib/types";

/** Name/address/coordinates/radius inputs, with a "use my location" button. */
export default function ProjectFields({ project }: { project?: Project }) {
  const t = useTranslations("manager");
  const [lat, setLat] = useState(project ? String(project.lat) : "");
  const [lng, setLng] = useState(project ? String(project.lng) : "");
  const [locating, setLocating] = useState(false);

  function useMyLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 20000 },
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="pf-name">{t("name")}</label>
        <input id="pf-name" name="name" required defaultValue={project?.name} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="pf-address">{t("address")}</label>
        <input id="pf-address" name="address" defaultValue={project?.address ?? ""} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="pf-lat">{t("lat")}</label>
        <input
          id="pf-lat"
          name="lat"
          required
          inputMode="decimal"
          dir="ltr"
          value={lat}
          onChange={(e) => setLat(e.target.value)}
          className="input"
          placeholder="32.0853"
        />
      </div>
      <div>
        <label className="label" htmlFor="pf-lng">{t("lng")}</label>
        <input
          id="pf-lng"
          name="lng"
          required
          inputMode="decimal"
          dir="ltr"
          value={lng}
          onChange={(e) => setLng(e.target.value)}
          className="input"
          placeholder="34.7818"
        />
      </div>
      <div>
        <label className="label" htmlFor="pf-radius">{t("radius")}</label>
        <input
          id="pf-radius"
          name="radius_m"
          type="number"
          min={20}
          max={5000}
          required
          defaultValue={project?.radius_m ?? 150}
          className="input"
        />
      </div>
      <div className="flex items-end">
        <button type="button" onClick={useMyLocation} disabled={locating} className="btn-ghost w-full">
          <Icon name="my_location" /> {locating ? "…" : t("useMyLocation")}
        </button>
      </div>
    </div>
  );
}
