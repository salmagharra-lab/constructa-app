import { getTranslations } from "next-intl/server";
import Icon from "./Icon";
import Logo from "./Logo";

/** Logo, name and title above the login and sign-up forms. */
export default async function AuthIntro({ title }: { title: string }) {
  const t = await getTranslations("common");
  return (
    <div className="my-6 space-y-4 text-center">
      <p className="flex items-center justify-center gap-3 text-4xl font-bold tracking-wide">
        <Logo className="size-14" dark />
        {t("appName")}
      </p>
      <p className="mx-auto flex w-fit items-center gap-2 rounded-full bg-tint-3 px-4 py-2 text-sm font-semibold">
        <Icon name="verified" className="text-accent-strong" />
        {t("tagline")}
      </p>
      <h1 className="text-2xl font-bold">{title}</h1>
    </div>
  );
}

/** What works without reception: a task photo is kept on the phone and sent later. */
export async function OfflineNote() {
  const t = await getTranslations("auth");
  return (
    <p className="mt-4 flex items-center gap-3 rounded-xl bg-go-soft p-4 text-sm font-medium text-go-strong">
      <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-white/70">
        <Icon name="cloud_sync" className="size-6" />
      </span>
      {t("offlineNote")}
    </p>
  );
}
