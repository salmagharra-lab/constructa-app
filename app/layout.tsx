import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import TomatoSplash from "@/components/TomatoSplash";
import { dirFor } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "CONSTRUCTA",
  description: "Attendance and daily tasks for construction sites",
  appleWebApp: { capable: true, title: "CONSTRUCTA", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f59e0b",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  const messages = await getMessages();
  const t = await getTranslations("a11y");
  return (
    <html lang={locale} dir={dirFor(locale)}>
      <body className="min-h-dvh antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-[60] focus:rounded-lg focus:bg-stone-900 focus:px-4 focus:py-3 focus:text-white"
          >
            {t("skipToContent")}
          </a>
          {children}
          <footer className="border-t border-stone-200 px-4 py-4 text-center text-sm">
            <Link href="/accessibility" className="inline-block py-2 font-medium text-amber-800 underline">
              {t("statementLink")}
            </Link>
          </footer>
          <TomatoSplash />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
