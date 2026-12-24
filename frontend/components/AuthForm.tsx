"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { authenticate } from "@/app/actions";
import { localeNames, locales } from "@/lib/i18n";
import { AuthHeading, FormError, SubmitButton, linkClass, useAuthError } from "./AuthParts";
import VerifyForm from "./VerifyForm";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const tc = useTranslations("common");
  const locale = useLocale();
  const errorText = useAuthError();
  // What was typed, while waiting for the code that was sent to the email.
  const [account, setAccount] = useState<FormData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    try {
      const { error } = await authenticate(mode, form);
      if (error === "verify") {
        form.delete("password");
        setAccount(form);
        return;
      }
      if (error) {
        setError(errorText(error));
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

  if (account) return <VerifyForm account={account} signup={mode === "signup"} onBack={() => setAccount(null)} />;

  return (
    <form onSubmit={onSubmit} className="card space-y-4">
      <AuthHeading icon="construction" title={mode === "login" ? t("login") : t("signup")} hint={t("formHint")} />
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
        <>
          <p className="rounded-xl bg-tint-3 p-3 text-sm font-semibold text-ink">{t("workerOnlyNote")}</p>
          <div>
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
        </>
      )}
      <FormError text={error} />
      <SubmitButton busy={busy}>{mode === "login" ? t("login") : t("signup")}</SubmitButton>
      {mode === "login" && (
        <Link href="/forgot-password" className={linkClass}>
          {t("forgot")}
        </Link>
      )}
      <Link href={mode === "login" ? "/signup" : "/login"} className={linkClass}>
        {mode === "login" ? t("noAccount") : t("haveAccount")}
      </Link>
    </form>
  );
}
