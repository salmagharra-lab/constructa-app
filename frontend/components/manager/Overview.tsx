import { getTranslations } from "next-intl/server";

export type OverviewData = { projects: number; onSite: number; dueToday: number; doneToday: number; overdue: number };

/** Totals over all of the manager's projects (from the backend: GET /api/overview). */
export default async function Overview({ data }: { data: OverviewData }) {
  const t = await getTranslations("manager.overview");
  const tiles = [
    { label: t("projects"), value: String(data.projects), icon: "🏗️", tone: "border-stone-500" },
    { label: t("onSite"), value: String(data.onSite), icon: "👷", tone: "border-green-700" },
    { label: t("tasksToday"), value: `${data.doneToday}/${data.dueToday}`, icon: "✓", tone: "border-blue-700" },
    { label: t("overdue"), value: String(data.overdue), icon: "⏰", tone: data.overdue ? "border-amber-600" : "border-green-700" },
  ];
  return (
    <section aria-labelledby="overview-title">
      <h2 id="overview-title" className="h2">
        {t("title")}
      </h2>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className={`rounded-2xl border-2 bg-white p-4 text-stone-950 ${tile.tone}`}>
            <dt className="text-sm font-bold">
              <span aria-hidden>{tile.icon} </span>
              {tile.label}
            </dt>
            <dd dir="ltr" className="mt-1 text-start text-3xl font-extrabold tabular-nums">
              {tile.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
