// Task board: which column a task belongs to, and the filters. Pure rules, no DB access.
import type { LocationRow, Task } from "./types";

export type Column = "planned" | "today" | "done";
export type StatusFilter = "all" | Column | "late";
export type BoardTask = Task & { priority?: number; trade?: string | null; estimated_hours?: number | null };

export const isLate = (t: Pick<Task, "status" | "due_date">, today: string) => t.status === "open" && t.due_date < today;

/** Late tasks stay in the "today" column: they are what has to be done now. */
export function columnOf(t: Pick<Task, "status" | "due_date">, today: string): Column {
  return t.status === "done" ? "done" : t.due_date > today ? "planned" : "today";
}

/** The location itself and everything inside it. */
export function subtreeIds(locations: Pick<LocationRow, "id" | "parent_id">[], root: string): Set<string> {
  const ids = new Set([root]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const l of locations) {
      if (l.parent_id && ids.has(l.parent_id) && !ids.has(l.id)) {
        ids.add(l.id);
        grew = true;
      }
    }
  }
  return ids;
}

export interface BoardFilters {
  q: string;
  /** Every chosen level must contain the task (building, floor, unit). */
  places: string[];
  trade: string;
  /** "" | "user:<id>" | "team:<id>" */
  assign: string;
  date: string;
}

export function filterTasks<T extends BoardTask>(
  tasks: T[],
  f: BoardFilters,
  locations: Pick<LocationRow, "id" | "parent_id">[],
  textOf: (t: T) => string,
): T[] {
  const sets = f.places.filter(Boolean).map((id) => subtreeIds(locations, id));
  const q = f.q.trim().toLowerCase();
  return tasks.filter(
    (t) =>
      sets.every((s) => t.location_id !== null && s.has(t.location_id)) &&
      (!f.trade || t.trade === f.trade) &&
      (!f.assign || f.assign === `user:${t.assignee_id}` || f.assign === `team:${t.team_id}`) &&
      (!f.date || t.due_date === f.date) &&
      (!q || textOf(t).toLowerCase().includes(q)),
  );
}

export const shortId = (id: string) => `TSK-${id.slice(0, 4).toUpperCase()}`;

/** One CSV cell. A leading = + - @ would run as a formula in Excel, so it gets an apostrophe. */
export function csvCell(value: string | number | null | undefined): string {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
