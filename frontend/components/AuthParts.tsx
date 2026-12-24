"use client";

import { useTranslations } from "next-intl";
import type { AuthError } from "@/lib/authErrors";
import Icon from "./Icon";
import type { IconName } from "./iconPaths";

/** Icon, title and one line of explanation at the top of a sign-in card. */
export function AuthHeading({ icon, title, hint }: { icon: IconName; title: string; hint: string }) {
  return (
    <div className="flex items-center gap-4">
      <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-tint-3 text-accent-strong">
        <Icon name={icon} className="size-9" />
      </span>
      <div>
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="text-sm text-muted">{hint}</p>
      </div>
    </div>
  );
}

/** Text of an error code; "verify" is a step, not an error, so it never gets here. */
export function useAuthError() {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  return (error: AuthError) => {
    if (error === "credentials") return t("loginError");
    if (error === "exists") return t("emailExists");
    if (error === "shortPassword") return t("passwordHint");
    if (error === "code") return t("codeError");
    if (error === "tooMany") return t("tooMany");
    return te("generic");
  };
}

export function FormError({ text }: { text: string | null }) {
  if (!text) return null;
  return <p role="alert" className="rounded-xl bg-alert-soft p-3 text-sm font-semibold text-alert-strong">{text}</p>;
}

export function SubmitButton({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <button className="btn-primary min-h-14 w-full text-lg" disabled={busy} aria-busy={busy}>
      {busy && <span aria-hidden="true" className="size-5 animate-spin rounded-full border-2 border-ink/30 border-t-ink" />}
      {children}
      {!busy && <Icon name="arrow_back" className="size-5 ltr:rotate-180" />}
    </button>
  );
}

export const linkClass =
  "flex min-h-11 w-full items-center justify-center text-sm font-semibold text-accent-strong underline";

/** The 6-digit code from the email. Phones offer to fill it in. */
export function CodeField() {
  const t = useTranslations("auth");
  return (
    <div>
      <label className="label" htmlFor="code">
        {t("code")}
      </label>
      <input
        id="code"
        name="code"
        required
        autoFocus
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={12}
        dir="ltr"
        aria-describedby="code-hint"
        className="input text-center text-2xl font-bold tracking-[0.3em]"
      />
      <p id="code-hint" className="mt-1 text-xs text-stone-600">
        {t("codeHint")}
      </p>
    </div>
  );
}
