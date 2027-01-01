// Exceptions queue for the manager dashboard. Pure rules over data the dashboard already loads
// (no DB access, no schema): the queue is for review only and never blocks a task closed on site.

export type ExceptionKind = "hours" | "geofence" | "tasks";
export type ExceptionCode = "long_open_shift" | "long_shift" | "edited_shift" | "edge_of_radius" | "overdue_tasks";

export interface ExceptionItem {
  id: string;
  kind: ExceptionKind;
  code: ExceptionCode;
  worker?: string;
  /** "rule" as built here; the triage agent (lib/triage.ts) changes it to "triage_agent". */
  source: "rule" | "triage_agent";
  /** The shift the flag is about; unset for project-wide flags. */
  shiftId?: string;
  /** Numbers for the message: hours, meters, radius, count. */
  values: Record<string, number>;
}

export interface ExceptionShift {
  id: string;
  worker: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInDistanceM: number | null;
  editedAt: string | null;
}

export const LONG_SHIFT_HOURS = 12;
/** A check-in this close to the edge of the radius may be a GPS drift worth a look. */
export const EDGE_OF_RADIUS_RATIO = 0.8;

export function buildExceptions(input: {
  shifts: ExceptionShift[];
  radiusM: number;
  overdueTasks: number;
  now: number;
  dayStartIso: string;
}): ExceptionItem[] {
  const { shifts, radiusM, overdueTasks, now, dayStartIso } = input;
  const items: ExceptionItem[] = [];
  const dayStart = new Date(dayStartIso).getTime();

  for (const s of shifts) {
    const hours = ((s.checkOutAt ? new Date(s.checkOutAt).getTime() : now) - new Date(s.checkInAt).getTime()) / 3_600_000;
    if (hours > LONG_SHIFT_HOURS) {
      items.push({
        id: `${s.id}:long`,
        shiftId: s.id,
        source: "rule",
        kind: "hours",
        code: s.checkOutAt ? "long_shift" : "long_open_shift",
        worker: s.worker,
        values: { hours: Math.floor(hours) },
      });
    }
    if (s.editedAt && new Date(s.editedAt).getTime() >= dayStart) {
      items.push({
        id: `${s.id}:edited`,
        shiftId: s.id,
        source: "rule",
        kind: "hours",
        code: "edited_shift",
        worker: s.worker,
        values: {},
      });
    }
    if (radiusM > 0 && s.checkInDistanceM != null && s.checkInDistanceM >= radiusM * EDGE_OF_RADIUS_RATIO) {
      items.push({
        id: `${s.id}:edge`,
        shiftId: s.id,
        source: "rule",
        kind: "geofence",
        code: "edge_of_radius",
        worker: s.worker,
        values: { meters: s.checkInDistanceM, radius: radiusM },
      });
    }
  }

  if (overdueTasks > 0) {
    items.push({ id: "tasks:overdue", source: "rule", kind: "tasks", code: "overdue_tasks", values: { count: overdueTasks } });
  }
  return items;
}
