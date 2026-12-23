import { getTranslations } from "next-intl/server";
import { decideSuggestion, generateSuggestions } from "@/app/manager/assign-actions";
import Icon from "@/components/Icon";
import type { SuggestionFacts } from "@/lib/assign";

export type PendingSuggestion = {
  id: string;
  title: string;
  worker: string;
  reason: string | null;
  facts: SuggestionFacts;
};

const NOTES = ["ok", "off", "limit", "unavailable", "failed", "none", "stale"];

/** Suggested assignments. A task changes only when the manager presses Approve. */
export default async function AssignmentSuggestions({
  projectId,
  items,
  note,
}: {
  projectId: string;
  items: PendingSuggestion[];
  note?: string;
}) {
  const t = await getTranslations("manager.suggestions");

  const why = (f: SuggestionFacts) =>
    [
      t("load", { tasks: f.openTasks, hours: f.openHours }),
      f.tradeMatch === true ? t("tradeMatch") : f.tradeMatch === false ? t("tradeMismatch") : "",
      f.onSite ? t("onSite") : "",
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <section aria-labelledby="assign-title" className="card space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="assign-title" className="flex items-center gap-2 text-lg font-semibold">
          <Icon name="handshake" className="size-[22px] text-accent" />
          {t("title")}
        </h2>
        <form action={generateSuggestions} className="ms-auto">
          <input type="hidden" name="project_id" value={projectId} />
          <button className="btn-dark">{t("suggest")}</button>
        </form>
      </div>
      <p className="text-sm text-stone-700">{t("hint")}</p>
      {note && NOTES.includes(note) && (
        <p role="status" className="font-semibold text-stone-800">
          {t(`note.${note}`)}
        </p>
      )}

      {items.length > 0 && (
        <ul className="divide-y divide-stone-200">
          {items.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                <span className="block font-semibold">
                  <bdi>{s.title}</bdi> {t("to")} <bdi>{s.worker}</bdi>
                </span>
                {s.reason && (
                  <span className="block text-sm">
                    <bdi>{s.reason}</bdi>
                  </span>
                )}
                <span className="block text-sm text-stone-700">{why(s.facts)}</span>
              </span>
              <div className="flex gap-2">
                {(["approve", "reject"] as const).map((decision) => (
                  <form key={decision} action={decideSuggestion}>
                    <input type="hidden" name="project_id" value={projectId} />
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="decision" value={decision} />
                    <button
                      className={`min-h-12 ${decision === "approve" ? "btn-dark" : "btn-ghost"}`}
                      aria-label={t(`${decision}Task`, { title: s.title })}
                    >
                      {t(decision)}
                    </button>
                  </form>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
