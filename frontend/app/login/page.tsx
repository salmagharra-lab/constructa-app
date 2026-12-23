import { getTranslations } from "next-intl/server";
import AuthForm from "@/components/AuthForm";
import AuthIntro, { OfflineNote } from "@/components/AuthIntro";
import ContactSection from "@/components/ContactSection";
import Header from "@/components/Header";

export default async function LoginPage() {
  const t = await getTranslations("common");
  return (
    <>
      <Header home="/" />
      <main id="main" tabIndex={-1} className="mx-auto max-w-md p-4">
        <AuthIntro title={t("greeting")} />
        <AuthForm mode="login" />
        <OfflineNote />
        <ContactSection />
      </main>
    </>
  );
}
