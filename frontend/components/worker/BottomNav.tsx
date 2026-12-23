import Link from "next/link";
import { getTranslations } from "next-intl/server";
import Icon from "@/components/Icon";
import type { IconName } from "@/components/iconPaths";

/** Bottom bar of the worker area: tasks, attendance and tasks that have a training video. */
export default async function BottomNav({ active }: { active: "tasks" | "attendance" | "videos" | null }) {
  const t = await getTranslations("worker.nav");
  const items: { key: "tasks" | "attendance" | "videos"; href: string; icon: IconName }[] = [
    { key: "tasks", href: "/worker", icon: "task_alt" },
    { key: "attendance", href: "/worker#attendance", icon: "badge" },
    { key: "videos", href: "/worker?tab=videos", icon: "school" },
  ];
  return (
    <nav data-bottom-nav aria-label={t("label")} className="fixed inset-x-0 bottom-0 z-20 bg-white shadow-[0_-2px_10px_rgb(15_30_54/0.12)]">
      <ul className="mx-auto grid max-w-lg grid-cols-3 gap-1 p-1">
        {items.map((i) => (
          <li key={i.key}>
            <Link
              href={i.href}
              aria-current={active === i.key ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg text-sm font-semibold ${
                active === i.key ? "bg-tint-3 text-accent-strong" : "text-ink hover:bg-tint"
              }`}
            >
              <Icon name={i.icon} className="size-6" />
              {t(i.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
