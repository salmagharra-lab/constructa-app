"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import Icon from "@/components/Icon";
import type { IconName } from "@/components/iconPaths";
import Logo from "@/components/Logo";

type Props = {
  project: { id: string; name: string } | null;
  projects: { id: string; name: string }[];
  onSite: number | null;
};

/** Logo, project switcher, menu and "on site now". Used by the fixed side menu and the phone drawer. */
function NavContent({ project, projects, onSite, onNavigate }: Props & { onNavigate?: () => void }) {
  const t = useTranslations("manager.nav");
  const tc = useTranslations("common");
  const pathname = usePathname();
  const router = useRouter();
  const base = project ? `/manager/projects/${project.id}` : "";
  const items: { href: string; label: string; icon: IconName }[] = project
    ? [
        { href: base, label: t("dashboard"), icon: "dashboard" },
        { href: `${base}/tasks`, label: t("board"), icon: "checklist_rtl" },
        { href: `${base}/tasks/new`, label: t("newTask"), icon: "add_task" },
        { href: `${base}/workers`, label: t("workers"), icon: "engineering" },
        { href: `${base}/attendance`, label: t("attendance"), icon: "schedule" },
        { href: `${base}/setup`, label: t("hierarchy"), icon: "account_tree" },
        { href: `${base}/reports`, label: t("reports"), icon: "analytics" },
      ]
    : [{ href: "/manager", label: t("projects"), icon: "domain" }];

  return (
    <>
      <Link href="/manager" onClick={onNavigate} className="flex h-20 shrink-0 items-center gap-3 bg-navy px-4 text-white">
        <Logo />
        <span>
          <span className="block text-lg font-semibold tracking-wide">{tc("appName")}</span>
          <span className="block text-xs font-medium text-on-navy">{t("subtitle")}</span>
        </span>
      </Link>

      {project && (
        <div className="p-4">
          <label className="block rounded-xl bg-tint p-2 focus-within:ring-2 focus-within:ring-navy">
            <span className="block text-xs font-bold text-muted">{t("activeProject")}</span>
            <select
              className="min-h-10 w-full cursor-pointer bg-transparent text-sm font-semibold outline-none"
              value={project.id}
              onChange={(e) => {
                onNavigate?.();
                router.push(e.target.value ? `/manager/projects/${e.target.value}` : "/manager");
              }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value="">{t("allProjects")}</option>
            </select>
          </label>
        </div>
      )}

      <nav aria-label={t("menu")} className={`flex-1 space-y-1 overflow-y-auto px-2 ${project ? "" : "pt-4"}`}>
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-12 items-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors ${
                active ? "bg-navy text-white" : "text-muted hover:bg-tint-3 hover:text-ink"
              }`}
            >
              <Icon name={item.icon} className="size-[22px]" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {onSite !== null && (
        <div className="p-4">
          <p className="flex items-center gap-2 rounded-xl bg-tint p-3">
            <Icon name="verified" className="size-6 text-accent" />
            <span className="text-sm font-semibold">{t("onSite", { count: onSite })}</span>
          </p>
        </div>
      )}
    </>
  );
}

export default function SideNav(props: Props) {
  return (
    <aside data-sidebar className="fixed inset-y-0 start-0 z-30 hidden w-72 flex-col bg-white shadow-md lg:flex">
      <NavContent {...props} />
    </aside>
  );
}

/** Phone and tablet: the same menu in a drawer. <dialog> keeps the focus inside and closes on Escape. */
export function MobileMenu(props: Props) {
  const t = useTranslations("manager.nav");
  const tc = useTranslations("common");
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  useEffect(() => ref.current?.close(), [pathname]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label={t("menu")}
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
        className="grid size-12 place-items-center rounded-xl bg-navy text-white"
      >
        <Icon name="menu" className="size-6" />
      </button>
      <dialog
        ref={ref}
        aria-label={t("menu")}
        className="drawer w-80 max-w-[85vw] bg-white"
        onClick={(e) => e.target === ref.current && ref.current?.close()}
      >
        <div className="flex h-full flex-col">
          <NavContent {...props} onNavigate={() => ref.current?.close()} />
          <button type="button" onClick={() => ref.current?.close()} className="btn-ghost m-4 mt-0">
            <Icon name="close" />
            {tc("close")}
          </button>
        </div>
      </dialog>
    </div>
  );
}
