import Link from "next/link";
import { getTranslations } from "next-intl/server";

/** Site-wide footer; the accessibility statement must be reachable from every page. */
export default async function AppFooter() {
  const t = await getTranslations("a11y");
  const tp = await getTranslations("privacy");
  return (
    <footer className="mx-auto max-w-5xl px-4 pb-24 pt-6 text-center text-sm text-stone-600">
      <Link href="/accessibility" className="font-medium underline underline-offset-4">
        ♿ {t("statement")}
      </Link>
      <span aria-hidden className="mx-2">
        ·
      </span>
      <Link href="/privacy" className="font-medium underline underline-offset-4">
        {tp("link")}
      </Link>
    </footer>
  );
}
