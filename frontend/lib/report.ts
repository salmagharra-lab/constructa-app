// The numbers of the daily report, calculated in code (no DB access, no AI).
// No worker names, emails, positions or photos go in here: these facts are sent to the AI model.
import type { ProgressTask } from "./progress";

export interface ReportShift {
  user_id: string;
  check_in_at: string;
  check_out_at: string | null;
}

export interface ReportFacts {
  date: string;
  projectName: string;
  completedToday: { count: number; titles: string[] };
  pending: { count: number; titles: string[] };
  overdue: { count: number; items: { title: string; daysLate: number }[] };
  progress: { done: number; total: number; percent: number };
  attendance: { workers: number; onSite: number; hours: number };
}

export const MAX_LISTED = 30;
const MAX_TITLE = 200;
const short = (s: string) => s.slice(0, MAX_TITLE);

export function buildReportFacts(input: {
  date: string;
  projectName: string;
  tasks: ProgressTask[];
  /** Overdue tasks, from findDelays(). */
  delays: { task: ProgressTask; daysLate: number }[];
  /** Shifts that touch the report day. */
  shifts: ReportShift[];
  /** UTC instants (ISO) of the local day's start and end. */
  dayStartIso: string;
  dayEndIso: string;
  now: number;
}): ReportFacts {
  const { date, tasks, delays, shifts, now } = input;
  const start = Date.parse(input.dayStartIso);
  const end = Date.parse(input.dayEndIso);

  const completed = tasks.filter((t) => {
    if (t.status !== "done" || !t.completed_at) return false;
    const at = Date.parse(t.completed_at);
    return at >= start && at < end;
  });
  const pending = tasks.filter((t) => t.status === "open" && t.due_date <= date);
  const done = tasks.filter((t) => t.status === "done").length;

  // Only the part of each shift inside the day counts.
  let ms = 0;
  for (const s of shifts) {
    const from = Math.max(Date.parse(s.check_in_at), start);
    const to = Math.min(s.check_out_at ? Date.parse(s.check_out_at) : now, end);
    ms += Math.max(0, to - from);
  }

  return {
    date,
    projectName: short(input.projectName),
    completedToday: { count: completed.length, titles: completed.slice(0, MAX_LISTED).map((t) => short(t.title)) },
    pending: { count: pending.length, titles: pending.slice(0, MAX_LISTED).map((t) => short(t.title)) },
    overdue: {
      count: delays.length,
      items: delays.slice(0, MAX_LISTED).map((d) => ({ title: short(d.task.title), daysLate: d.daysLate })),
    },
    progress: { done, total: tasks.length, percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0 },
    attendance: {
      workers: new Set(shifts.map((s) => s.user_id)).size,
      onSite: new Set(shifts.filter((s) => !s.check_out_at).map((s) => s.user_id)).size,
      hours: Math.round((ms / 3_600_000) * 10) / 10,
    },
  };
}
