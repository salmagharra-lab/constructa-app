// The Manager Agent's coordination: asks the existing agents (progress, daily report, assignment)
// for their part and puts it in one brief. Plain code (no DB access, no AI). It only reads:
// assignment proposals are shown, never saved or applied.
import { suggestByRules, type Candidate, type SuggestionFacts, type TaskToAssign } from "./assign.ts";
import { buildExceptions, type ExceptionCode } from "./exceptions.ts";
import { findDelays, type ProgressTask } from "./progress.ts";
import { buildReportFacts, type ReportFacts, type ReportShift } from "./report.ts";

export type AgentId = "progress" | "report" | "assignment";
export type AgentStatus = "ok" | "no_data" | "failed";
export type MissingCode = "tasks" | "attendance" | "assignment" | "no_workers" | "no_trade" | "not_proposed";

export interface ManagerShift extends ReportShift {
  id: string;
  check_in_distance_m: number | null;
  edited_at: string | null;
}

export interface AssignInput {
  candidates: Candidate[];
  unassigned: TaskToAssign[];
  waitingCount: number;
  nameOf: (userId: string) => string;
}

export interface ManagerBrief {
  date: string;
  projectName: string;
  agents: Record<AgentId, AgentStatus>;
  progress: Pick<ReportFacts, "completedToday" | "pending" | "overdue" | "progress"> | null;
  attendance: (ReportFacts["attendance"] & { exceptions: { code: ExceptionCode; count: number }[] }) | null;
  assignment: {
    unassigned: number;
    waitingApproval: number;
    /** Shown to the manager only: the worker's name never goes to the model. */
    proposals: { title: string; worker: string; facts: SuggestionFacts }[];
    notProposed: number;
  } | null;
  missing: { code: MissingCode; count?: number }[];
}

export function buildManagerBrief(input: {
  date: string;
  projectName: string;
  /** null when the query failed. */
  tasks: ProgressTask[] | null;
  shifts: ManagerShift[] | null;
  assign: AssignInput | null;
  radiusM: number;
  dayStartIso: string;
  dayEndIso: string;
  now: number;
}): ManagerBrief {
  const { date, tasks, shifts, assign } = input;
  const facts = buildReportFacts({
    date,
    projectName: input.projectName,
    tasks: tasks ?? [],
    delays: findDelays(tasks ?? [], date),
    shifts: shifts ?? [],
    dayStartIso: input.dayStartIso,
    dayEndIso: input.dayEndIso,
    now: input.now,
  });

  const counts = new Map<ExceptionCode, number>();
  const exceptions = buildExceptions({
    shifts: (shifts ?? []).map((s) => ({
      id: s.id,
      worker: "",
      checkInAt: s.check_in_at,
      checkOutAt: s.check_out_at,
      checkInDistanceM: s.check_in_distance_m,
      editedAt: s.edited_at,
    })),
    radiusM: input.radiusM,
    overdueTasks: 0, // the progress agent reports those
    now: input.now,
    dayStartIso: input.dayStartIso,
  });
  for (const e of exceptions) counts.set(e.code, (counts.get(e.code) ?? 0) + 1);

  const rules = assign ? suggestByRules(assign.unassigned, assign.candidates, date) : [];
  const titles = new Map(assign?.unassigned.map((t) => [t.id, t.title]));
  const notProposed = assign ? assign.unassigned.length - rules.length : 0;

  const missing: ManagerBrief["missing"] = [];
  if (!tasks) missing.push({ code: "tasks" });
  if (!shifts) missing.push({ code: "attendance" });
  if (!assign) missing.push({ code: "assignment" });
  if (assign && !assign.candidates.length) missing.push({ code: "no_workers" });
  const noTrade = assign?.candidates.filter((c) => !c.trade?.trim()).length ?? 0;
  if (noTrade) missing.push({ code: "no_trade", count: noTrade });
  if (notProposed) missing.push({ code: "not_proposed", count: notProposed });

  return {
    date,
    projectName: facts.projectName,
    agents: {
      progress: !tasks ? "failed" : tasks.length ? "ok" : "no_data",
      report: !tasks || !shifts ? "failed" : tasks.length || shifts.length ? "ok" : "no_data",
      assignment: !assign ? "failed" : assign.candidates.length ? "ok" : "no_data",
    },
    progress: tasks
      ? { completedToday: facts.completedToday, pending: facts.pending, overdue: facts.overdue, progress: facts.progress }
      : null,
    attendance: shifts
      ? { ...facts.attendance, exceptions: [...counts].map(([code, count]) => ({ code, count })) }
      : null,
    assignment: assign
      ? {
          unassigned: assign.unassigned.length,
          waitingApproval: assign.waitingCount,
          proposals: rules.map((r) => ({
            title: titles.get(r.taskId)!.slice(0, 200),
            worker: assign.nameOf(r.userId),
            facts: r.facts,
          })),
          notProposed,
        }
      : null,
    missing,
  };
}

/** What the model may see: task titles, the project name and counts. No worker names or ids. */
export function toModelFacts(brief: ManagerBrief) {
  const { assignment, ...rest } = brief;
  return {
    ...rest,
    assignment: assignment && {
      unassignedTasks: assignment.unassigned,
      proposalsWaitingForApproval: assignment.waitingApproval,
      newProposalsNotYetSaved: assignment.proposals.length,
      tasksWithoutProposal: assignment.notProposed,
    },
  };
}
export type ManagerModelFacts = ReturnType<typeof toModelFacts>;
