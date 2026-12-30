// The assignment agent's input, read with the manager's own session (Row Level Security applies).
// Used by the suggestions and by the Manager Agent. Reads only.
import { DEFAULT_TASK_HOURS, type Candidate, type TaskToAssign } from "./assign.ts";
import type { ManagerDb } from "./reportData";

type TaskRow = {
  id: string;
  title: string;
  priority: number;
  estimated_hours: number | string | null;
  trade: string | null;
  due_date: string;
  assignee_id: string | null;
  team_id: string | null;
};
type MemberRow = {
  user_id: string;
  team_id: string | null;
  trade: string | null;
  profiles: { full_name: string; email: string | null } | null;
};

/** The caller must have checked that the project is the manager's. Null when a query failed. */
export async function loadAssignData(db: ManagerDb, projectId: string, today: string, dayStartIso: string) {
  const [tasks, members, absences, shifts, pending] = await Promise.all([
    db
      .from("tasks")
      .select("id, title, priority, estimated_hours, trade, due_date, assignee_id, team_id")
      .eq("project_id", projectId)
      .eq("status", "open")
      .returns<TaskRow[]>(),
    db
      .from("project_members")
      .select("user_id, team_id, trade, profiles(full_name, email)")
      .eq("project_id", projectId)
      .returns<MemberRow[]>(),
    db
      .from("worker_unavailability")
      .select("user_id, from_date, to_date")
      .eq("project_id", projectId)
      .returns<{ user_id: string; from_date: string; to_date: string }[]>(),
    db
      .from("attendance")
      .select("user_id")
      .eq("project_id", projectId)
      .gte("check_in_at", dayStartIso)
      .returns<{ user_id: string }[]>(),
    db
      .from("assignment_suggestions")
      .select("task_id")
      .eq("project_id", projectId)
      .eq("status", "pending")
      .returns<{ task_id: string }[]>(),
  ]);
  if (tasks.error || members.error || absences.error || shifts.error || pending.error) return null;

  const open = tasks.data ?? [];
  const hours = (t: TaskRow) => (t.estimated_hours == null ? null : Number(t.estimated_hours));
  const onSite = new Set((shifts.data ?? []).map((s) => s.user_id));
  const candidates: Candidate[] = (members.data ?? []).map((m) => {
    const own = open.filter((t) => t.assignee_id === m.user_id);
    return {
      userId: m.user_id,
      teamId: m.team_id,
      trade: m.trade,
      openTasks: own.length,
      openHours: own.reduce((sum, t) => sum + (hours(t) ?? DEFAULT_TASK_HOURS), 0),
      onSiteToday: onSite.has(m.user_id),
      absences: (absences.data ?? []).filter((a) => a.user_id === m.user_id).map((a) => ({ from: a.from_date, to: a.to_date })),
    };
  });

  const waiting = new Set((pending.data ?? []).map((p) => p.task_id));
  const unassigned: TaskToAssign[] = open
    .filter((t) => !t.assignee_id && !waiting.has(t.id))
    .map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      hours: hours(t),
      trade: t.trade,
      dueDate: t.due_date,
      teamId: t.team_id,
    }));

  const nameOf = (userId: string) => {
    const p = members.data?.find((m) => m.user_id === userId)?.profiles;
    return p?.full_name || p?.email || "—";
  };

  return { open, candidates, unassigned, waitingCount: waiting.size, nameOf };
}
