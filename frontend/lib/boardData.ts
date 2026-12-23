import type { dbFor } from "./neon/server";
import type { BoardTask } from "./board";
import { locationPath } from "./locations";
import type { LocationRow, Member, Team } from "./types";

/** Everything the board and its Excel export need. RLS decides what the caller may see. */
export async function loadBoard(db: ReturnType<typeof dbFor>, projectId: string) {
  const [{ data: tasks }, { data: locations }, { data: teams }, { data: members }] = await Promise.all([
    db.from("tasks").select("*").eq("project_id", projectId).order("due_date").order("created_at").returns<BoardTask[]>(),
    db.from("locations").select("*").eq("project_id", projectId).returns<LocationRow[]>(),
    db.from("teams").select("*").eq("project_id", projectId).order("name").returns<Team[]>(),
    db.from("project_members").select("user_id, team_id, profiles(full_name, email)").eq("project_id", projectId).returns<Member[]>(),
  ]);
  const nameOf = (uid: string | null) => {
    const p = members?.find((m) => m.user_id === uid)?.profiles;
    return p?.full_name || p?.email || "—";
  };
  const whoOf = (task: BoardTask, everyone: string) =>
    task.assignee_id ? nameOf(task.assignee_id) : task.team_id ? (teams?.find((x) => x.id === task.team_id)?.name ?? "—") : everyone;
  return {
    tasks: tasks ?? [],
    locations: locations ?? [],
    teams: teams ?? [],
    members: members ?? [],
    nameOf,
    whoOf,
    pathOf: (task: BoardTask) => locationPath(locations ?? [], task.location_id),
  };
}
