"use server";

import { getLocale } from "next-intl/server";
import { anthropicClient } from "@/lib/ai/client";
import { readAiConfig } from "@/lib/ai/config";
import { runGuarded, type AiResult } from "@/lib/ai/gate";
import { summarize, type Summary } from "@/lib/ai/summary";
import { requireRole } from "@/lib/auth";
import { findDelays, type ProgressTask } from "@/lib/progress";
import { buildReportFacts, type ReportFacts, type ReportShift } from "@/lib/report";
import { localDateString, startOfLocalDay } from "@/lib/time";

export type DailyReport = { facts: ReportFacts; narrative: AiResult<Summary> };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Today's report of one of the manager's projects. Reads only; returns null when it can't be built. */
export async function generateDailyReport(projectId: string): Promise<DailyReport | null> {
  // A Server Action can be called by anyone, so check the caller here and not only on the page.
  const { db, userId } = await requireRole("manager");
  if (typeof projectId !== "string" || !UUID.test(projectId)) return null;

  const { data: project } = await db
    .from("projects")
    .select("name")
    .eq("id", projectId)
    .eq("owner_id", userId)
    .maybeSingle<{ name: string }>();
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
      .select("user_id, check_in_at, check_out_at")
      .eq("project_id", projectId)
      .or(`check_in_at.gte.${dayStartIso},check_out_at.is.null,check_out_at.gte.${dayStartIso}`)
      .returns<ReportShift[]>(),
  ]);
  if (tasks.error || shifts.error) return null;

  const facts = buildReportFacts({
    date,
    projectName: project.name,
    tasks: tasks.data ?? [],
    delays: findDelays(tasks.data ?? [], date),
    shifts: shifts.data ?? [],
    dayStartIso,
    dayEndIso: dayEnd.toISOString(),
    now,
  });

  const ai = readAiConfig(process.env);
  const locale = await getLocale();
  const narrative = await runGuarded({
    enabled: ai.enabled,
    claim: async () => {
      const { error } = await db.rpc("claim_ai_request", { p_project: projectId, p_feature: "daily_report" });
      return error ? error.message : null;
    },
    call: () => {
      if (!ai.enabled) throw new Error("ai disabled");
      return summarize(anthropicClient(ai.apiKey), facts, locale, ai.model);
    },
    log: (message) => console.error(message),
  });

  return { facts, narrative };
}
