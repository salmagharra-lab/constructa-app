// The daily report's input, read with the manager's own session (Row Level Security applies).
// Used by the daily report and by the Manager Agent.
import type { requireRole } from "./auth";
import type { ProgressTask } from "./progress";
import type { ReportShift } from "./report";
import { localDateString, startOfLocalDay } from "./time.ts";

export type ManagerDb = Awaited<ReturnType<typeof requireRole>>["db"];

export interface DayShift extends ReportShift {
  id: string;
  check_in_distance_m: number | null;
  edited_at: string | null;
}

/** Returns null when the project isn't this manager's. A list is null when its query failed. */
export async function loadReportData(db: ManagerDb, userId: string, projectId: string) {
  const { data: project } = await db
    .from("projects")
    .select("name, radius_m")
    .eq("id", projectId)
    .eq("owner_id", userId)
    .maybeSingle<{ name: string; radius_m: number }>();
  if (!project) return null;

  const now = Date.now();
  const date = localDateString(new Date(now));
  const dayStart = startOfLocalDay(date);
  // 36 hours later is always inside the next local day, also when the clocks change.
  const dayEnd = startOfLocalDay(localDateString(new Date(dayStart.getTime() + 36 * 3600_000)));
  const dayStartIso = dayStart.toISOString();

  const [tasks, shifts] = await Promise.all([
    db
      .from("tasks")
      .select("id, title, status, due_date, completed_at, assignee_id, team_id, location_id")
      .eq("project_id", projectId)
      .order("created_at")
      .returns<ProgressTask[]>(),
    db
      .from("attendance")
      .select("id, user_id, check_in_at, check_out_at, check_in_distance_m, edited_at")
      .eq("project_id", projectId)
      .or(`check_in_at.gte.${dayStartIso},check_out_at.is.null,check_out_at.gte.${dayStartIso}`)
      .returns<DayShift[]>(),
  ]);

  return {
    project,
    date,
    now,
    dayStartIso,
    dayEndIso: dayEnd.toISOString(),
    tasks: tasks.error ? null : (tasks.data ?? []),
    shifts: shifts.error ? null : (shifts.data ?? []),
  };
}
