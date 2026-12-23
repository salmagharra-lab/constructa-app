import { getTranslations } from "next-intl/server";
import Kpi from "./Kpi";

export type OverviewData = { projects: number; onSite: number; dueToday: number; doneToday: number; overdue: number };

/** Totals over all of the manager's projects (from the backend: GET /api/overview). */
export default async function Overview({ data }: { data: OverviewData }) {
  const t = await getTranslations("manager.overview");
  return (
    <section aria-labelledby="overview-title">
      <h2 id="overview-title" className="h2">
        {t("title")}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={t("projects")} value={String(data.projects)} icon="domain" />
        <Kpi label={t("onSite")} value={String(data.onSite)} icon="groups" />
        <Kpi label={t("tasksToday")} value={String(data.doneToday)} suffix={`/ ${data.dueToday}`} icon="fact_check" />
        <Kpi label={t("overdue")} value={String(data.overdue)} icon="warning" tone={data.overdue ? "alert" : "navy"} />
      </div>
    </section>
  );
}
