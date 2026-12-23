import { getTranslations } from "next-intl/server";
import Icon from "@/components/Icon";
import { addAbsence, removeAbsence, setMemberTrade } from "@/app/manager/assign-actions";

export type PlanningWorker = { userId: string; name: string; trade: string | null };
export type Absence = { id: string; userId: string; from: string; to: string };

/** Trades and planned absences, used by the assignment suggestions. */
export default async function PlanningSetup({
  projectId,
  workers,
  absences,
}: {
  projectId: string;
  workers: PlanningWorker[];
  absences: Absence[];
}) {
  const t = await getTranslations("manager.planning");
  const tc = await getTranslations("common");
  const hidden = <input type="hidden" name="project_id" value={projectId} />;
  const nameOf = (id: string) => workers.find((w) => w.userId === id)?.name ?? "—";

  if (!workers.length) return null;
  return (
    <section className="card space-y-4">
      <h2 className="h2">
        <Icon name="event_busy" className="size-[22px] text-accent" />
        {t("title")}
      </h2>

      <ul className="divide-y divide-stone-100">
        {workers.map((w) => (
          <li key={w.userId} className="py-2">
            <form action={setMemberTrade} className="flex flex-wrap items-center gap-2">
              {hidden}
              <input type="hidden" name="user_id" value={w.userId} />
              <label className="min-w-0 flex-1 font-medium" htmlFor={`trade-${w.userId}`}>
                {t("tradeOf", { name: w.name })}
              </label>
              <input id={`trade-${w.userId}`} name="trade" defaultValue={w.trade ?? ""} maxLength={60} className="input w-48" />
              <button className="btn-ghost min-h-12">{tc("save")}</button>
            </form>
          </li>
        ))}
      </ul>

      <h3 className="font-bold">{t("absences")}</h3>
      <ul className="divide-y divide-stone-100">
        {absences.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="flex-1">
              <bdi>{nameOf(a.userId)}</bdi> · <span dir="ltr">{a.from} – {a.to}</span>
            </span>
            <form action={removeAbsence}>
              {hidden}
              <input type="hidden" name="id" value={a.id} />
              <button className="min-h-12 rounded-lg px-3 text-sm text-red-700 hover:bg-red-50">{tc("delete")}</button>
            </form>
          </li>
        ))}
      </ul>
      <form action={addAbsence} className="grid gap-3 sm:grid-cols-4">
        {hidden}
        <div>
          <label className="label" htmlFor="absence-worker">{t("worker")}</label>
          <select id="absence-worker" name="user_id" className="input">
            {workers.map((w) => (
              <option key={w.userId} value={w.userId}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="absence-from">{t("from")}</label>
          <input id="absence-from" name="from_date" type="date" required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="absence-to">{t("to")}</label>
          <input id="absence-to" name="to_date" type="date" required className="input" />
        </div>
        <div className="flex items-end">
          <button className="btn-dark w-full">{t("addAbsence")}</button>
        </div>
      </form>
    </section>
  );
}
