import { getTranslations } from "next-intl/server";

/** First focusable element on every page: jumps over the header to <main id="main">. */
export default async function SkipLink() {
  const t = await getTranslations("a11y");
  return (
    <a href="#main" className="skip-link">
      {t("skip")}
    </a>
  );
}
