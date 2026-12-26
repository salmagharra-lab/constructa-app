import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Header from "@/components/Header";
import { PRIVACY_CONTACT_EMAIL, PRIVACY_UPDATED, RETENTION } from "@/lib/privacy";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacy");
  return { title: `${t("link")} · CONSTRUCTA` };
}

/** Privacy and data retention policy. Public, so it can be read before signing in. */
export default async function PrivacyPolicy() {
  const t = await getTranslations("privacy.page");
  const locale = await getLocale();
  const updated = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(PRIVACY_UPDATED));

  const sections = [
    { id: "data", items: t.raw("dataItems") as string[] },
    { id: "access", items: t.raw("accessItems") as string[] },
    {
      id: "retention",
      items: [
        t("retentionAttendance", { months: RETENTION.attendanceMonths }),
        t("retentionLocation", { days: RETENTION.locationDays }),
        t("retentionPhotos", { months: RETENTION.photoMonths }),
        t("retentionNote"),
      ],
    },
    { id: "rights", items: t.raw("rightsItems") as string[] },
  ];

  return (
    <>
      <Header home="/" />
      <main id="main" tabIndex={-1} className="mx-auto max-w-3xl space-y-4 p-4 pb-16">
        <h1 className="mt-4 text-3xl font-bold">{t("title")}</h1>

        <p className="rounded-xl border-2 border-amber-600 bg-amber-50 p-4 font-semibold leading-7 text-amber-950">{t("safetyNote")}</p>

        {sections.map(({ id, items }) => (
          <section key={id} aria-labelledby={`privacy-${id}`} className="card">
            <h2 id={`privacy-${id}`} className="h2">
              {t(`${id}Title`)}
            </h2>
            <ul className="list-disc space-y-2 ps-6 leading-7">
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}

        <p className="card leading-7">
          <span className="font-semibold">{t("contact")}: </span>
          <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`} dir="ltr" className="underline">
            {PRIVACY_CONTACT_EMAIL}
          </a>
        </p>

        <p className="text-sm text-stone-600">{t("updated", { date: updated })}</p>
      </main>
    </>
  );
}
