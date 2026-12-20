import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Header from "@/components/Header";
import { ACCESSIBILITY_COORDINATOR, ACCESSIBILITY_STATEMENT_UPDATED } from "@/lib/accessibility";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("a11y");
  return { title: `${t("statement")} · CONSTRUCTA` };
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-2 ps-6 leading-7">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export default async function AccessibilityStatement() {
  const t = await getTranslations("a11y.page");
  const locale = await getLocale();
  const c = ACCESSIBILITY_COORDINATOR;
  const updated = new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(ACCESSIBILITY_STATEMENT_UPDATED));

  return (
    <>
      <Header home="/" />
      <main id="main" tabIndex={-1} className="mx-auto max-w-3xl space-y-6 p-4 pb-16">
        <h1 className="mt-4 text-3xl font-bold">{t("title")}</h1>
        <p className="leading-7">{t("intro")}</p>

        <section aria-labelledby="a11y-level" className="card space-y-2">
          <h2 id="a11y-level" className="h2">
            {t("levelTitle")}
          </h2>
          <p className="leading-7">{t("level")}</p>
        </section>

        <section aria-labelledby="a11y-made" className="card">
          <h2 id="a11y-made" className="h2">
            {t("madeTitle")}
          </h2>
          <List items={t.raw("madeItems") as string[]} />
        </section>

        <section aria-labelledby="a11y-how" className="card">
          <h2 id="a11y-how" className="h2">
            {t("howTitle")}
          </h2>
          <List items={t.raw("howItems") as string[]} />
        </section>

        <section aria-labelledby="a11y-limits" className="card">
          <h2 id="a11y-limits" className="h2">
            {t("limitsTitle")}
          </h2>
          <List items={t.raw("limitsItems") as string[]} />
        </section>

        <section aria-labelledby="a11y-contact" className="card space-y-3">
          <h2 id="a11y-contact" className="h2">
            {t("contactTitle")}
          </h2>
          <p className="leading-7">{t("contactBody")}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="font-semibold">{t("coordinator")}</dt>
            <dd>{c.name}</dd>
            <dt className="font-semibold">{t("email")}</dt>
            <dd>
              <a href={`mailto:${c.email}`} dir="ltr" className="underline">
                {c.email}
              </a>
            </dd>
            <dt className="font-semibold">{t("phone")}</dt>
            <dd>
              <a href={`tel:${c.phoneDisplay.replace(/[^\d+]/g, "")}`} dir="ltr" className="underline">
                {c.phoneDisplay}
              </a>
            </dd>
          </dl>
        </section>

        <p className="text-sm text-stone-600">{t("updated", { date: updated })}</p>
      </main>
    </>
  );
}
