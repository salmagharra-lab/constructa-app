import { getTranslations } from "next-intl/server";
import AuthIntro from "@/components/AuthIntro";
import Header from "@/components/Header";
import ResetForm from "@/components/ResetForm";

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth");
  return (
    <>
      <Header home="/" />
      <main id="main" tabIndex={-1} className="mx-auto max-w-md p-4">
        <AuthIntro title={t("resetTitle")} />
        <ResetForm />
      </main>
    </>
  );
}
