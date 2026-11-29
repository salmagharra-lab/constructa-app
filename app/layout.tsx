import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import A11yMenu from "@/components/a11y/A11yMenu";
import AppFooter from "@/components/a11y/AppFooter";
import SkipLink from "@/components/a11y/SkipLink";
import TomatoSplash from "@/components/TomatoSplash";
import { A11Y_INIT_SCRIPT } from "@/lib/accessibility";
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
  // Never block pinch-zoom (accessibility): no maximumScale / userScalable here.
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    // Classes on <html> are set by A11Y_INIT_SCRIPT before hydration.
    <html lang={locale} dir={dirFor(locale)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: A11Y_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <SkipLink />
          {children}
          <AppFooter />
          <A11yMenu />
          <TomatoSplash />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
