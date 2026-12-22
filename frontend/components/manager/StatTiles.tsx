import { getTranslations } from "next-intl/server";

/** Four live numbers at the top of the manager dashboard: on site, hours, progress, exceptions. */
export default async function StatTiles({
  onSite,
  totalHours,
  progressPct,
  exceptions,
}: {
  onSite: number;
  totalHours: number;
  progressPct: number;
  exceptions: number;
}) {
  const t = await getTranslations("manager");
  const tiles = [
    { label: t("onSiteNow"), value: String(onSite), tone: "border-green-700 text-green-950", icon: "🟢" },
    { label: t("totalHoursToday"), value: totalHours.toFixed(1), tone: "border-stone-500 text-stone-950", icon: "🕒" },
    { label: t("overall"), value: `${progressPct}%`, tone: "border-blue-700 text-blue-950", icon: "📈" },
    {
      label: t("exceptionsTitle"),
      value: String(exceptions),
      tone: exceptions ? "border-amber-600 text-amber-950" : "border-green-700 text-green-950",
      icon: "⚑",
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className={`rounded-2xl border-2 bg-white p-4 ${tile.tone}`}>
          <dt className="text-sm font-bold">
            <span aria-hidden>{tile.icon} </span>
            {tile.label}
          </dt>
          <dd className="mt-1 text-4xl font-extrabold tabular-nums">{tile.value}</dd>
        </div>
      ))}
    </dl>
  );
}
