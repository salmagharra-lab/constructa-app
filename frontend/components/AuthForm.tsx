"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import Icon from "@/components/Icon";
import { authenticate } from "@/app/actions";
import { localeNames, locales } from "@/lib/i18n";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    try {
      const { error } = await authenticate(mode, form);
      if (error) {
        setError(
          error === "credentials" ? t("loginError") : error === "exists" ? t("emailExists") : error === "shortPassword" ? t("passwordHint") : te("generic"),
        );
        return;
      }
      // A full page load: replace() + refresh() together sometimes left a blank page.
      window.location.replace("/");
    } catch {
      setError(te("generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-4">
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-tint-3 text-accent-strong">
          <Icon name="construction" className="size-9" />
        </span>
        <div>
          <h2 className="text-2xl font-bold">{mode === "login" ? t("login") : t("signup")}</h2>
          <p className="text-sm text-muted">{t("formHint")}</p>
        </div>
      </div>
      {mode === "signup" && (
        <div>
          <label className="label" htmlFor="full_name">
            {t("fullName")}
          </label>
          <input id="full_name" name="full_name" required className="input" autoComplete="name" />
        </div>
      )}
      <div>
        <label className="label" htmlFor="email">
          {t("email")}
        </label>
        <input id="email" name="email" type="email" required dir="ltr" className="input" autoComplete="email" />
      </div>
      <div>
        <label className="label" htmlFor="password">
          {t("password")}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={mode === "signup" ? 8 : undefined}
          dir="ltr"
          className="input"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />
        {mode === "signup" && <p className="mt-1 text-xs text-stone-500">{t("passwordHint")}</p>}
      </div>
      {mode === "signup" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset className="sm:col-span-2">
            <legend className="label">{t("role")}</legend>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-tint-3 p-1">
              {(["worker", "manager"] as const).map((r) => (
                <label
                  key={r}
                  className="flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-center text-sm font-semibold text-muted has-checked:bg-white has-checked:text-ink has-checked:shadow-sm has-focus-visible:ring-3 has-focus-visible:ring-[#1d4ed8]"
                >
                  <input type="radio" name="role" value={r} defaultChecked={r === "worker"} className="sr-only" />
                  <Icon name={r === "worker" ? "engineering" : "domain"} className="size-6 text-accent-strong" />
                  {t(r === "worker" ? "roleWorker" : "roleManager")}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="language">
              {tc("language")}
            </label>
            <select id="language" name="language" className="input" defaultValue={locale}>
              {locales.map((l) => (
                <option key={l} value={l}>
                  {localeNames[l]}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {error && <p role="alert" className="rounded-xl bg-alert-soft p-3 text-sm font-semibold text-alert-strong">{error}</p>}
      <button
        className="btn-primary min-h-14 w-full text-lg"
        disabled={busy}
        aria-busy={busy}
      >
        {busy && (
          <span
            aria-hidden="true"
            className="size-5 animate-spin rounded-full border-2 border-ink/30 border-t-ink"
          />
        )}
        {mode === "login" ? t("login") : t("signup")}
        {!busy && <Icon name="arrow_back" className="size-5 ltr:rotate-180" />}
      </button>
      <Link href={mode === "login" ? "/signup" : "/login"} className="flex min-h-11 items-center justify-center text-sm font-semibold text-accent-strong underline">
        {mode === "login" ? t("noAccount") : t("haveAccount")}
      </Link>
    </form>
  );
}
