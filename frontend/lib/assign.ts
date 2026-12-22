// Rules for assignment suggestions (no DB access, no AI): who may take a task and who has the
// lightest load. Dates are yyyy-mm-dd in the site timezone.

export const DEFAULT_TASK_HOURS = 2;
export const MAX_SUGGESTIONS = 20;

export interface Candidate {
  userId: string;
  teamId: string | null;
  trade: string | null;
  openTasks: number;
  openHours: number;
  onSiteToday: boolean;
  absences: { from: string; to: string }[];
}

export interface TaskToAssign {
  id: string;
  title: string;
  priority: number; // 3 = high
  hours: number | null;
  trade: string | null;
  dueDate: string;
  teamId: string | null;
}

export interface SuggestionFacts {
  openTasks: number;
  openHours: number;
  /** null when the task asks for no trade. */
  tradeMatch: boolean | null;
  onSite: boolean;
}

export interface RuleSuggestion {
  taskId: string;
  userId: string;
  eligible: string[];
  facts: SuggestionFacts;
}

const same = (a: string | null, b: string | null) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

export function eligibleFor(task: TaskToAssign, candidates: Candidate[], today: string): Candidate[] {
  // An overdue task will be worked on now.
  const day = task.dueDate > today ? task.dueDate : today;
  const free = candidates.filter(
    (c) => (!task.teamId || c.teamId === task.teamId) && !c.absences.some((a) => a.from <= day && day <= a.to),
  );
  if (!task.trade) return free;
  const skilled = free.filter((c) => same(c.trade, task.trade));
  // Nobody has the trade: still offer someone, and say that the trade doesn't match.
  return skilled.length ? skilled : free;
}

/** One suggestion per task, high priority and early dates first. Each pick adds to that worker's load. */
export function suggestByRules(tasks: TaskToAssign[], candidates: Candidate[], today: string): RuleSuggestion[] {
  const load = new Map(candidates.map((c) => [c.userId, { tasks: c.openTasks, hours: c.openHours }]));
  const ordered = [...tasks].sort((a, b) => b.priority - a.priority || a.dueDate.localeCompare(b.dueDate));
  const out: RuleSuggestion[] = [];

  for (const task of ordered.slice(0, MAX_SUGGESTIONS)) {
    const eligible = eligibleFor(task, candidates, today);
    if (!eligible.length) continue;
    const onSite = (c: Candidate) => (task.dueDate <= today && c.onSiteToday ? 1 : 0);
    const [best] = [...eligible].sort(
      (a, b) =>
        load.get(a.userId)!.hours - load.get(b.userId)!.hours ||
        onSite(b) - onSite(a) ||
        load.get(a.userId)!.tasks - load.get(b.userId)!.tasks ||
        a.userId.localeCompare(b.userId),
    );
    const current = load.get(best.userId)!;
    out.push({
      taskId: task.id,
      userId: best.userId,
      eligible: eligible.map((c) => c.userId),
      facts: {
        openTasks: current.tasks,
        openHours: current.hours,
        tradeMatch: task.trade ? same(best.trade, task.trade) : null,
        onSite: best.onSiteToday,
      },
    });
    load.set(best.userId, { tasks: current.tasks + 1, hours: current.hours + (task.hours ?? DEFAULT_TASK_HOURS) });
  }
  return out;
}
