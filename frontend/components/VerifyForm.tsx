"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { resendCode, verifyCode } from "@/app/actions";
import { AuthHeading, CodeField, FormError, SubmitButton, linkClass, useAuthError } from "./AuthParts";

/** Second step of sign-up (or of a first login): the code that was sent to the email. */
export default function VerifyForm({ account, signup, onBack }: { account: FormData; signup: boolean; onBack: () => void }) {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const locale = useLocale();
  const errorText = useAuthError();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const email = String(account.get("email") ?? "").trim();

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

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.set("email", email);
    // The name and language typed at sign-up; the profile is created only now.
    form.set("full_name", String(account.get("full_name") ?? ""));
    form.set("language", String(account.get("language") ?? locale));
    void run(async () => {
      const { error } = await verifyCode(form);
      if (error) setError(errorText(error));
      else window.location.replace("/");
    });
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-4">
      <AuthHeading icon="verified" title={t("verifyTitle")} hint={t("verifySent", { email })} />
      <CodeField />
      <FormError text={error} />
      <p role="status" className="text-center text-sm font-semibold text-go-strong empty:hidden">
        {resent ? t("resent") : ""}
      </p>
      <SubmitButton busy={busy}>{t("verify")}</SubmitButton>
      <button
        type="button"
        disabled={busy}
        className={linkClass}
        onClick={() =>
          run(async () => {
            const { error } = await resendCode(email);
            if (error) setError(errorText(error));
            else setResent(true);
          })
        }
      >
        {t("resend")}
      </button>
      <button type="button" disabled={busy} className={linkClass} onClick={onBack}>
        {signup ? t("otherEmail") : t("backToLogin")}
      </button>
    </form>
  );
}
