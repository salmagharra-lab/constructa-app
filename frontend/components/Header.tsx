import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { signOut } from "@/app/actions";
import Icon from "./Icon";
import LangSwitcher from "./LangSwitcher";
import Logo from "./Logo";

/** Top bar of the worker, login and information pages. The manager area uses ManagerShell. */
export default async function Header({ home, name }: { home: string; name?: string }) {
  const t = await getTranslations("common");
  return (
    <header className="sticky top-0 z-10 bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2">
        <Link href={home} className="flex min-h-12 items-center gap-2 text-lg font-bold tracking-wide">
          <Logo className="size-9" dark />
          {t("appName")}
        </Link>
        <span className="ms-auto hidden truncate text-sm font-medium text-muted sm:block">{name}</span>
        <span className="ms-auto sm:ms-0">
          <LangSwitcher />
        </span>
        {name !== undefined && (
          <form action={signOut}>
            <button title={t("logout")} className="flex min-h-12 min-w-12 items-center justify-center gap-1 rounded-lg px-2 text-sm font-semibold text-muted hover:bg-tint-2">
              <Icon name="logout" className="size-5 rtl:rotate-180" />
              <span className="max-sm:sr-only">{t("logout")}</span>
            </button>
          </form>
        )}
      </div>
    </header>
  );
}
