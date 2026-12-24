"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { finishReset, requestReset } from "@/app/actions";
import { AuthHeading, CodeField, FormError, SubmitButton, linkClass, useAuthError } from "./AuthParts";

/** Forgotten password: ask for the email, then for the emailed code and a new password. */
export default function ResetForm() {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const errorText = useAuthError();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(step: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setResent(false);
    try {
      await step();
    } catch {
      setError(te("generic"));
    } finally {
      setBusy(false);
    }
  }

  const askForCode = (again: boolean) =>
    run(async () => {
      const { error } = await requestReset(email);
      if (error) return setError(errorText(error));
      setSent(true);
      setResent(again);
    });

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sent) return void askForCode(false);
    const form = new FormData(e.currentTarget);
    form.set("email", email);
    void run(async () => {
      const { error } = await finishReset(form);
      // The password was saved, but the account still has to confirm its email: the login page does that.
      if (error === "verify") window.location.replace("/login");
      else if (error) setError(errorText(error));
      else window.location.replace("/");
    });
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-4">
      <AuthHeading icon="lock" title={t("resetTitle")} hint={sent ? t("resetSent", { email: email.trim() }) : t("resetHint")} />
      {sent ? (
        <>
          <CodeField />
          <div>
            <label className="label" htmlFor="password">
              {t("newPassword")}
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              dir="ltr"
              className="input"
              autoComplete="new-password"
              aria-describedby="password-hint"
            />
            <p id="password-hint" className="mt-1 text-xs text-stone-600">
              {t("passwordHint")}
            </p>
          </div>
        </>
      ) : (
        <div>
          <label className="label" htmlFor="email">
            {t("email")}
          </label>
          <input
            id="email"
            type="email"
            required
            dir="ltr"
            className="input"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
      )}
      <FormError text={error} />
      <p role="status" className="text-center text-sm font-semibold text-go-strong empty:hidden">
        {resent ? t("resent") : ""}
      </p>
      <SubmitButton busy={busy}>{sent ? t("savePassword") : t("sendCode")}</SubmitButton>
      {sent && (
        <>
          <button type="button" disabled={busy} className={linkClass} onClick={() => askForCode(true)}>
            {t("resend")}
          </button>
          <button
            type="button"
            disabled={busy}
            className={linkClass}
            onClick={() => {
              setSent(false);
              setError(null);
              setResent(false);
            }}
          >
            {t("otherEmail")}
          </button>
        </>
      )}
      <Link href="/login" className={linkClass}>
        {t("backToLogin")}
      </Link>
    </form>
  );
}
