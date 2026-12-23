"use server";

import { getLocale } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { askForAssignments, buildAssignRequest, mergeSuggestions, type ModelSuggestions } from "@/lib/ai/assign";
import { anthropicClient } from "@/lib/ai/client";
import { readAiConfig } from "@/lib/ai/config";
import { runGuarded } from "@/lib/ai/gate";
import { DEFAULT_TASK_HOURS, suggestByRules, type Candidate, type TaskToAssign } from "@/lib/assign";
import { requireRole } from "@/lib/auth";
import { parseRpcError } from "@/lib/rpcErrors";
import { localDateString, startOfLocalDay } from "@/lib/time";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** The signed-in manager and one of their own projects, or away. */
async function ownProject(f: FormData) {
  const session = await requireRole("manager");
  const projectId = str(f, "project_id");
  if (!UUID.test(projectId)) redirect("/manager");
  const { data } = await session.db
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("owner_id", session.userId)
    .maybeSingle();
  if (!data) redirect("/manager?error=not_owner");
  return { ...session, projectId };
}

/** Back to a page of this project with `error` or `note` set. Never to an address from the form. */
function back(projectId: string, page: "tasks" | "workers", key?: "error" | "note", value?: string): never {
  revalidatePath("/manager", "layout");
  redirect(`/manager/projects/${projectId}/${page}${key ? `?${key}=${encodeURIComponent(value!)}` : ""}`);
}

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

/** Saves pending suggestions for open tasks without a worker. No task is changed here. */
export async function generateSuggestions(f: FormData) {
  const { db, userId, projectId } = await ownProject(f);
  const today = localDateString();
  const dayStart = startOfLocalDay(today).toISOString();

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
      .gte("check_in_at", dayStart)
      .returns<{ user_id: string }[]>(),
    db
      .from("assignment_suggestions")
      .select("task_id")
      .eq("project_id", projectId)
      .eq("status", "pending")
      .returns<{ task_id: string }[]>(),
  ]);
  if (tasks.error || members.error || absences.error || shifts.error || pending.error) {
    back(projectId, "tasks", "error", "generic");
  }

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

  const rules = suggestByRules(unassigned, candidates, today);
  if (!rules.length) back(projectId, "tasks", "note", "none");

  const ai = readAiConfig(process.env);
  const locale = await getLocale();
  const answer = await runGuarded<ModelSuggestions>({
    enabled: ai.enabled,
    claim: async () => {
      const { error } = await db.rpc("claim_ai_request", { p_project: projectId, p_feature: "assign_suggest" });
      return error ? error.message : null;
    },
    call: () => {
      if (!ai.enabled) throw new Error("ai disabled");
      return askForAssignments(anthropicClient(ai.apiKey), buildAssignRequest(rules, unassigned, candidates, locale, ai.model));
    },
    log: (message) => console.error(message),
  });

  const nameOf = (uid: string) => {
    const p = members.data?.find((m) => m.user_id === uid)?.profiles;
    return p?.full_name || p?.email || "—";
  };
  const merged = mergeSuggestions(rules, answer.status === "ok" ? answer.value : null, candidates, nameOf);
  const { error } = await db.from("assignment_suggestions").insert(
    merged.map((s) => {
      const task = open.find((t) => t.id === s.taskId)!;
      return {
        project_id: projectId,
        task_id: s.taskId,
        suggested_user_id: s.userId,
        prev_assignee_id: task.assignee_id,
        prev_team_id: task.team_id,
        reason: s.reason,
        facts: s.facts,
        created_by: userId,
      };
    }),
  );
  if (error) back(projectId, "tasks", "error", "generic");
  back(projectId, "tasks", "note", answer.status);
}

/** The manager's approval or rejection. The database checks everything again and applies it. */
export async function decideSuggestion(f: FormData) {
  const { db, projectId } = await ownProject(f);
  const id = str(f, "id");
  const decision = str(f, "decision");
  if (!UUID.test(id) || (decision !== "approve" && decision !== "reject")) back(projectId, "tasks", "error", "invalid");
  const { data, error } = await db.rpc("decide_suggestion", { p_id: id, p_approve: decision === "approve" });
  if (error) back(projectId, "tasks", "error", parseRpcError(error.message).code);
  if (String(data) === "stale") back(projectId, "tasks", "note", "stale");
  back(projectId, "tasks");
}

export async function setMemberTrade(f: FormData) {
  const { db, projectId } = await ownProject(f);
  const { error } = await db
    .from("project_members")
    .update({ trade: str(f, "trade").slice(0, 60) || null })
    .eq("project_id", projectId)
    .eq("user_id", str(f, "user_id"));
  if (error) back(projectId, "workers", "error", "generic");
  back(projectId, "workers");
}

export async function addAbsence(f: FormData) {
  const { db, projectId } = await ownProject(f);
  const user_id = str(f, "user_id");
  const from_date = str(f, "from_date");
  const to_date = str(f, "to_date");
  if (!UUID.test(user_id) || !DATE.test(from_date) || !DATE.test(to_date) || to_date < from_date) {
    back(projectId, "workers", "error", "invalid");
  }
  const { error } = await db.from("worker_unavailability").insert({ project_id: projectId, user_id, from_date, to_date });
  if (error) back(projectId, "workers", "error", "generic");
  back(projectId, "workers");
}

export async function removeAbsence(f: FormData) {
  const { db, projectId } = await ownProject(f);
  const { error } = await db.from("worker_unavailability").delete().eq("project_id", projectId).eq("id", str(f, "id"));
  if (error) back(projectId, "workers", "error", "generic");
  back(projectId, "workers");
}
