import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import ContactSection from "@/components/ContactSection";
import Header from "@/components/Header";
import { getSession } from "@/lib/auth";
import { isNeonConfigured } from "@/lib/neon/env";

export default async function Home() {
  if (!isNeonConfigured) {
    const t = await getTranslations("setup");
    const tc = await getTranslations("common");
    return (
      <>
        <Header home="/" />
        <main id="main" tabIndex={-1} className="mx-auto max-w-xl p-4">
          <h1 className="mt-6 text-center text-2xl font-bold">{tc("greeting")}</h1>
          <div className="card mt-6">
            <h1 className="h2">{t("title")}</h1>
            <p className="leading-7 text-stone-700">{t("body")}</p>
          </div>
          <ContactSection />
        </main>
      </>
    );
  }

  const { profile } = await getSession();
  redirect(profile.role === "manager" ? "/manager" : "/worker");
}
