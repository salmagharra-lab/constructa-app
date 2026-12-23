import { getTranslations } from "next-intl/server";
import AuthForm from "@/components/AuthForm";
import AuthIntro from "@/components/AuthIntro";
import Header from "@/components/Header";

export default async function SignupPage() {
  const t = await getTranslations("auth");
  return (
    <>
      <Header home="/" />
      <main id="main" tabIndex={-1} className="mx-auto max-w-md p-4">
        <AuthIntro title={t("signup")} />
        <AuthForm mode="signup" />
      </main>
    </>
  );
}
