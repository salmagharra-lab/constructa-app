import { getTranslations } from "next-intl/server";

export default async function ErrorBanner({ code }: { code?: string }) {
  if (!code) return null;
  const t = await getTranslations("errors");
  const message = t.has(code) ? t(code) : t("generic");
  return (
    <p role="alert" className="rounded-xl bg-alert-soft p-4 font-semibold text-alert-strong">
      {message}
    </p>
  );
}
