import { getTranslations } from "next-intl/server";
import Icon from "@/components/Icon";
import type { LocationProgress } from "@/lib/types";
import { Bar } from "./Kpi";

type Row = LocationProgress & { depth: number };

/** Progress per building / floor: closed tasks out of all tasks in the area. */
export default async function AreaProgress({ rows, children }: { rows: Row[]; children?: React.ReactNode }) {
  const t = await getTranslations("manager");
  const tk = await getTranslations("kinds");
  return (
    <section aria-labelledby="areas-title" className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id="areas-title" className="flex items-center gap-2 text-lg font-semibold">
          <Icon name="stairs" className="size-6 text-accent" />
          {t("progress")}
        </h2>
        {children}
      </div>
      {rows.length === 0 ? (
        <p className="text-muted">{t("noLocations")}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((l) => {
            const pct = l.total ? Math.round((l.done / l.total) * 100) : 0;
            return (
              <li key={l.id} className="space-y-2 rounded-xl bg-tint p-4" style={{ marginInlineStart: l.depth * 16 }}>
                <p className="flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    {tk(l.kind)} <bdi>{l.name}</bdi>
                  </span>
                  <span className={`flex items-center gap-1 text-lg font-bold tabular-nums ${pct === 100 ? "text-green-700" : pct >= 30 ? "text-accent-strong" : "text-navy-soft"}`}>
                    {pct}%{pct === 100 && <Icon name="verified" className="size-[18px]" />}
                  </span>
                </p>
                <Bar pct={pct} />
                <p className="text-xs font-semibold text-muted">{t("board.closedOf", { done: l.done, total: l.total })}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
