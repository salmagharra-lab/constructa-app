import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Header from "@/components/Header";
import { ACCESSIBILITY_STATEMENT_DATE, CONTACT_EMAIL, CONTACT_PHONE_DISPLAY, CONTACT_PHONE_TEL } from "@/lib/contact";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("a11y");
  return { title: `${t("title")} | CONSTRUCTA` };
}

/** Accessibility statement (Israeli accessibility regulations, IS 5568). Public: no login needed. */
export default async function AccessibilityPage() {
  const t = await getTranslations("a11y");
  const tc = await getTranslations("contact");
  const lists = [
    { id: "done", title: t("doneTitle"), items: t.raw("done") as string[] },
    { id: "how", title: t("howTitle"), items: t.raw("how") as string[] },
    { id: "limits", title: t("limitsTitle"), items: t.raw("limits") as string[] },
  ];

  return (
    <>
      <Header home="/" />
      <main id="main" className="mx-auto max-w-2xl space-y-4 p-4 pb-16">
        <h1 className="mt-4 text-2xl font-bold">{t("title")}</h1>
        <p className="leading-7 text-stone-700">{t("intro")}</p>

        <section aria-labelledby="a11y-level" className="card">
          <h2 id="a11y-level" className="h2">
            {t("levelTitle")}
          </h2>
          <p className="leading-7 text-stone-700">{t("level")}</p>
        </section>

        {lists.map((list) => (
          <section key={list.id} aria-labelledby={`a11y-${list.id}`} className="card">
            <h2 id={`a11y-${list.id}`} className="h2">
              {list.title}
            </h2>
            <ul className="list-disc space-y-2 ps-5 leading-7 text-stone-700">
              {list.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}

        <section aria-labelledby="a11y-contact" className="card">
          <h2 id="a11y-contact" className="h2">
            {t("contactTitle")}
          </h2>
          <p className="text-stone-700">{t("contactBody")}</p>
          <ul className="mt-3 space-y-1 text-stone-700">
            <li>
              {tc("email")}:{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} dir="ltr" className="font-medium underline">
                {CONTACT_EMAIL}
              </a>
            </li>
            <li>
              {tc("phone")}:{" "}
              <a href={`tel:${CONTACT_PHONE_TEL}`} dir="ltr" className="font-medium underline">
                {CONTACT_PHONE_DISPLAY}
              </a>
            </li>
          </ul>
        </section>

        <p className="text-sm text-stone-600">{t("updated", { date: ACCESSIBILITY_STATEMENT_DATE })}</p>
      </main>
    </>
  );
}
