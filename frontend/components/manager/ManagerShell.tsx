import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { signOut } from "@/app/actions";
import Icon from "@/components/Icon";
import LangSwitcher from "@/components/LangSwitcher";
import { APP_TIMEZONE } from "@/lib/time";
import SideNav, { MobileMenu } from "./SideNav";

/** Frame of the manager area: side menu on the start side, top bar with search, alerts and user. */
export default async function ManagerShell({
  name,
  project = null,
  projects = [],
  onSite = null,
  overdue = 0,
  children,
}: {
  name: string;
  project?: { id: string; name: string } | null;
  projects?: { id: string; name: string }[];
  onSite?: number | null;
  overdue?: number;
  children: React.ReactNode;
}) {
  const t = await getTranslations("manager.nav");
  const tc = await getTranslations("common");
  const ta = await getTranslations("auth");
  const locale = await getLocale();
  const nav = { project, projects, onSite };
  const today = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: APP_TIMEZONE }).format(new Date());

  return (
    <div data-shell className="lg:ps-72">
      <SideNav {...nav} />
      <header data-no-print className="sticky top-0 z-20 bg-white/95 shadow-sm backdrop-blur">
        <div className="flex min-h-20 flex-wrap items-center gap-2 px-4 py-2 sm:gap-3 lg:px-6">
          <MobileMenu {...nav} />
          <span className="hidden rounded-full bg-tint-2 px-4 py-1.5 text-sm font-semibold text-navy-soft 2xl:block">{t("portal")}</span>
          {project && (
            <form action={`/manager/projects/${project.id}/tasks`} role="search" className="relative order-last w-full sm:order-none sm:w-auto sm:flex-1 xl:max-w-sm">
              <Icon name="search" className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
              <input type="search" name="q" aria-label={t("search")} placeholder={t("search")} className="input rounded-xl border-transparent ps-10 text-sm" />
            </form>
          )}
          <span className="ms-auto hidden items-center gap-1.5 rounded-xl bg-tint px-3 py-2 text-sm font-semibold xl:flex">
            <Icon name="calendar_today" className="size-4 text-accent-strong" />
            {today}
          </span>
          {project && (
            <Link
              href={`/manager/projects/${project.id}/tasks?status=late`}
              aria-label={t("alerts", { count: overdue })}
              title={t("alerts", { count: overdue })}
              className="relative ms-auto grid size-12 place-items-center rounded-xl text-muted hover:bg-tint-3 xl:ms-0"
            >
              <Icon name="notifications" className="size-6" />
              {overdue > 0 && (
                <span aria-hidden className="absolute end-1 top-1 grid min-w-5 place-items-center rounded-full bg-alert px-1 text-xs font-bold text-white ring-2 ring-white">
                  {overdue}
                </span>
              )}
            </Link>
          )}
          <span className={project ? "" : "ms-auto xl:ms-0"}>
            <LangSwitcher />
          </span>
          <span className="hidden items-center gap-2 rounded-xl bg-tint px-3 py-1.5 md:flex">
            <span aria-hidden className="grid size-8 place-items-center rounded-full bg-navy text-white">
              <Icon name="person" className="size-[18px]" />
            </span>
            <span className="leading-tight">
              <span className="block max-w-36 truncate text-sm font-semibold">{name}</span>
              <span className="block text-xs text-muted">{ta("roleManager")}</span>
            </span>
          </span>
          <form action={signOut}>
            <button aria-label={tc("logout")} title={tc("logout")} className="grid size-12 place-items-center rounded-xl text-muted hover:bg-tint-3">
              <Icon name="logout" className="size-6 rtl:rotate-180" />
            </button>
          </form>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[1600px] space-y-6 p-4 pb-16 lg:p-8">
        {children}
      </main>
    </div>
  );
}
