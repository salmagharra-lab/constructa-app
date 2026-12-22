import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { signOut } from "@/app/actions";
import LangSwitcher from "./LangSwitcher";

export default async function Header({ home, name }: { home: string; name?: string }) {
  const t = await getTranslations("common");
  return (
    <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2">
        <Link href={home} className="flex items-center gap-2 text-lg font-black tracking-tight">
          <span className="grid size-8 place-items-center rounded-lg bg-blue-600 text-white" aria-hidden>
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5" />
              <path d="M14 6a6 6 0 0 1 6 6v3" />
              <path d="M4 15v-3a6 6 0 0 1 6-6" />
              <rect x="2" y="15" width="20" height="4" rx="1" />
            </svg>
          </span>
          {t("appName")}
        </Link>
        <span className="ms-auto hidden truncate text-sm text-stone-500 sm:block">{name}</span>
        <LangSwitcher />
        {name !== undefined && (
          <form action={signOut}>
            <button className="min-h-10 rounded-lg px-3 text-sm font-medium text-stone-600 hover:bg-stone-100">
              {t("logout")}
            </button>
          </form>
        )}
      </div>
    </header>
  );
}
