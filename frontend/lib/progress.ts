// Delay detection for the manager dashboard and the daily report. Plain rules over tasks the
// caller already loaded (no DB access, no AI). Dates are yyyy-mm-dd in the site timezone.

export interface ProgressTask {
  id: string;
  title: string;
  status: "open" | "done";
  due_date: string;
  completed_at: string | null;
  assignee_id: string | null;
  team_id: string | null;
  location_id: string | null;
}

export interface DelayedTask {
  task: ProgressTask;
  daysLate: number;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Open tasks whose due date has passed, the longest overdue first. */
export function findDelays(tasks: ProgressTask[], today: string): DelayedTask[] {
  return tasks
    .filter((t) => t.status === "open" && t.due_date < today)
    .map((task) => ({ task, daysLate: daysBetween(task.due_date, today) }))
    .sort((a, b) => b.daysLate - a.daysLate || a.task.title.localeCompare(b.task.title));
}
