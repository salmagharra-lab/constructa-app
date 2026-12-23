import { getLocale, getTranslations } from "next-intl/server";
import { deleteTask } from "@/app/manager/actions";
import Icon from "@/components/Icon";
import { isLate, shortId, type BoardTask } from "@/lib/board";
import { photoUrl } from "@/lib/neon/photos";
import { formatDateTime } from "@/lib/time";
import type { LocationKind } from "@/lib/types";

export type BoardItem = { task: BoardTask; parts: { kind: LocationKind; name: string }[]; who: string; doneBy: string };

export async function DeleteTask({ task, back }: { task: BoardTask; back: string }) {
  const tc = await getTranslations("common");
  return (
    <form action={deleteTask} data-no-print>
      <input type="hidden" name="id" value={task.id} />
      <input type="hidden" name="return_to" value={back} />
      <button
        aria-label={`${tc("delete")}: ${task.title}`}
        title={tc("delete")}
        className="grid size-11 place-items-center rounded-lg text-muted hover:bg-alert-soft hover:text-alert-strong"
      >
        <Icon name="delete" />
      </button>
    </form>
  );
}

export async function PriorityChip({ task }: { task: BoardTask }) {
  const t = await getTranslations("manager.suggestions");
  if (task.priority === 3) return <span className="chip rounded bg-accent-soft text-accent-strong">{t("priority")}: {t("high")}</span>;
  if (task.priority === 1) return <span className="chip rounded bg-tint-2 text-ink">{t("priority")}: {t("low")}</span>;
  return null;
}

/** One card on the board: coloured edge, number, title, place, photo or video, and who does it. */
export default async function BoardCard({ item: { task, parts, who, doneBy }, today, back }: { item: BoardItem; today: string; back: string }) {
  const t = await getTranslations("manager.board");
  const tt = await getTranslations("task");
  const tk = await getTranslations("kinds");
  const locale = await getLocale();
  const done = task.status === "done";
  const late = isLate(task, today);
  const edge = done ? "bg-go" : late ? "bg-alert" : task.due_date === today ? "bg-accent" : "bg-line";
  const due = new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric", timeZone: "UTC" }).format(new Date(`${task.due_date}T00:00:00Z`));
  const person = done ? doneBy : who;

  return (
    <article className={`relative space-y-3 overflow-hidden rounded-xl bg-white p-4 ps-5 shadow-sm ${late ? "ring-1 ring-alert/40" : ""}`}>
      <span aria-hidden className={`absolute inset-y-0 start-0 w-1.5 ${edge}`} />
      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted">
        <span dir="ltr">{shortId(task.id)}</span>
        {late && (
          <span className="chip bg-alert text-white">
            <Icon name="warning" className="size-3.5" />
            {tt("overdue")}
          </span>
        )}
        {done && (
          <span className="chip rounded bg-go-soft text-go-strong">
            <Icon name="check_circle" className="size-3.5" />
            {tt("completed")}
          </span>
        )}
        {!done && <PriorityChip task={task} />}
        {task.trade && <span className="chip rounded bg-tint-2 text-ink">{task.trade}</span>}
        <span className="-my-2 ms-auto">
          <DeleteTask task={task} back={back} />
        </span>
      </div>
      <h3 className="text-lg font-semibold leading-snug">
        <bdi>{task.title}</bdi>
      </h3>
      {parts.length > 0 && (
        <p className="flex flex-wrap items-center gap-1">
          <Icon name="location_on" className="size-4 text-accent-strong" />
          {parts.map((p, i) => (
            <span key={i} className="rounded bg-tint-2 px-2 py-0.5 text-xs font-semibold text-navy-soft">
              {tk(p.kind)} <bdi>{p.name}</bdi>
            </span>
          ))}
        </p>
      )}
      {done && task.photo_path && (
        <a href={photoUrl(task.id)} target="_blank" rel="noopener noreferrer" className="relative block h-36 overflow-hidden rounded-lg bg-tint-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl(task.id)} alt={task.title} loading="lazy" className="size-full object-cover" />
        </a>
      )}
      {!done && task.video_url && (
        <p className="flex items-center gap-2 rounded-lg bg-tint-3 px-3 py-2 text-sm font-semibold">
          <Icon name="smart_display" className="text-accent-strong" />
          {t("videoAttached")}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-tint p-2 text-sm">
        <span className="flex min-w-0 items-center gap-2 font-semibold">
          <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-white ${done ? "bg-green-700" : "bg-navy"}`}>
            <Icon name={task.team_id || (!task.assignee_id && !done) ? "groups" : "person"} className="size-4" />
          </span>
          <bdi className="truncate">{person}</bdi>
        </span>
        <span className={`flex items-center gap-1 text-xs font-bold ${late ? "text-alert" : done ? "text-go-strong" : "text-muted"}`}>
          <Icon name={done ? "done_all" : late ? "alarm" : "schedule"} className="size-4" />
          {done ? formatDateTime(task.completed_at, locale) : t("due", { date: due })}
        </span>
      </div>
    </article>
  );
}
