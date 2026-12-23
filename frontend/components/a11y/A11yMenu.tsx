"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_A11Y_PREFS,
  applyA11yPrefs,
  readA11yPrefs,
  saveA11yPrefs,
  type A11yPrefs,
} from "@/lib/accessibility";

/** Floating accessibility menu: text size, contrast, links, motion, readable font. */
export default function A11yMenu() {
  const t = useTranslations("a11y");
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<A11yPrefs>(DEFAULT_A11Y_PREFS);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => setPrefs(readA11yPrefs()), []);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function update(next: A11yPrefs) {
    setPrefs(next);
    applyA11yPrefs(next);
    saveA11yPrefs(next);
  }

  const toggles: { key: "contrast" | "links" | "noMotion" | "readable"; label: string; icon: string }[] = [
    { key: "contrast", label: t("contrast"), icon: "◐" },
    { key: "links", label: t("links"), icon: "🔗" },
    { key: "noMotion", label: t("noMotion"), icon: "⏸" },
    { key: "readable", label: t("readableFont"), icon: "Aa" },
  ];

  return (
    <div className="a11y-fab fixed z-40">
      {open && (
        <div
          ref={panelRef}
          id="a11y-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="a11y-title"
          // Scrollable, so the whole menu stays reachable with large text on short screens.
          className="mb-3 max-h-[calc(100dvh-6rem)] w-72 max-w-[calc(100vw-2rem)] space-y-3 overflow-y-auto overscroll-contain rounded-2xl border-2 border-stone-800 bg-white p-4 shadow-xl"
        >
          <h2 id="a11y-title" className="text-lg font-bold">
            {t("menu")}
          </h2>

          <div>
            <p className="label" id="a11y-text-size">
              {t("textSize")}
            </p>
            <div className="flex gap-2" role="group" aria-labelledby="a11y-text-size">
              <button
                type="button"
                className="btn-ghost flex-1"
                onClick={() => update({ ...prefs, text: Math.max(0, prefs.text - 1) as A11yPrefs["text"] })}
                disabled={prefs.text === 0}
                aria-label={t("smaller")}
              >
                A−
              </button>
              <span className="grid min-w-12 place-items-center font-semibold tabular-nums" aria-live="polite">
                {100 + [0, 12.5, 25, 50][prefs.text]}%
              </span>
              <button
                type="button"
                className="btn-ghost flex-1"
                onClick={() => update({ ...prefs, text: Math.min(3, prefs.text + 1) as A11yPrefs["text"] })}
                disabled={prefs.text === 3}
                aria-label={t("larger")}
              >
                A+
              </button>
            </div>
          </div>

          <ul className="space-y-2">
            {toggles.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  aria-pressed={prefs[item.key]}
                  onClick={() => update({ ...prefs, [item.key]: !prefs[item.key] })}
                  className={`btn w-full justify-start border-2 ${
                    prefs[item.key] ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-800"
                  }`}
                >
                  <span aria-hidden className="w-6 text-center">
                    {item.icon}
                  </span>
                  {item.label}
                  {prefs[item.key] && (
                    <span aria-hidden className="ms-auto">
                      ✓
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between gap-2 border-t border-stone-200 pt-3">
            <button type="button" className="text-sm font-medium underline" onClick={() => update(DEFAULT_A11Y_PREFS)}>
              {t("reset")}
            </button>
            <Link href="/accessibility" className="text-sm font-medium text-blue-800 underline" onClick={() => setOpen(false)}>
              {t("statement")}
            </Link>
          </div>
        </div>
      )}

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="a11y-panel"
        aria-label={t("menu")}
        title={t("menu")}
        className="grid size-14 place-items-center rounded-full border-2 border-white bg-blue-700 text-white shadow-lg hover:bg-blue-800"
      >
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden fill="currentColor">
          <circle cx="12" cy="4.5" r="2" />
          <path d="M4 8.5l8 1.5 8-1.5v2l-6 1.2V15l2 6h-2.2L12 16l-1.8 5H8l2-6v-3.3L4 10.5z" />
        </svg>
      </button>
    </div>
  );
}
