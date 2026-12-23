import { getLocale, getTranslations } from "next-intl/server";
import Icon from "@/components/Icon";
import { APP_TIMEZONE } from "@/lib/time";

/** Navy welcome banner: date, greeting by the hour at the site, and who is on site now. */
export default async function Hero({ name, project, children }: { name: string; project?: string; children?: React.ReactNode }) {
  const t = await getTranslations("manager.hero");
  const locale = await getLocale();
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: APP_TIMEZONE }).format(now));
  const part = hour < 5 || hour >= 18 ? "evening" : hour < 12 ? "morning" : "afternoon";
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: APP_TIMEZONE }).format(now);
  return (
    <section className="relative overflow-hidden rounded-xl bg-navy p-6 text-white shadow-md">
      <div aria-hidden className="absolute -end-12 -top-12 size-64 rounded-full bg-accent/10 blur-2xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-on-navy">{date}</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
            {t(part, { name })}
            {project && (
              <span className="block text-lg font-normal text-on-navy sm:text-xl">
                <bdi>{project}</bdi>
              </span>
            )}
          </h1>
        </div>
        {children}
      </div>
    </section>
  );
}

export function HeroBadge({ title, note }: { title: string; note: string }) {
  return (
    <p className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3">
      <span className="grid size-10 place-items-center rounded-lg bg-white/15">
        <Icon name="badge" className="size-6" />
      </span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-on-navy">{note}</span>
      </span>
    </p>
  );
}
