"use server";

import { getLocale } from "next-intl/server";
import { anthropicClient } from "@/lib/ai/client";
import { readAiConfig } from "@/lib/ai/config";
import { runGuarded, type AiResult } from "@/lib/ai/gate";
import { summarize, type Summary } from "@/lib/ai/summary";
import { requireRole } from "@/lib/auth";
import { findDelays } from "@/lib/progress";
import { buildReportFacts, type ReportFacts } from "@/lib/report";
import { loadReportData } from "@/lib/reportData";

export type DailyReport = { facts: ReportFacts; narrative: AiResult<Summary> };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Today's report of one of the manager's projects. Reads only; returns null when it can't be built. */
export async function generateDailyReport(projectId: string): Promise<DailyReport | null> {
  // A Server Action can be called by anyone, so check the caller here and not only on the page.
  const { db, userId } = await requireRole("manager");
  if (typeof projectId !== "string" || !UUID.test(projectId)) return null;

  const data = await loadReportData(db, userId, projectId);
  if (!data?.tasks || !data.shifts) return null;
  const { project, date, now, dayStartIso, dayEndIso, tasks, shifts } = data;

  const facts = buildReportFacts({
    date,
    projectName: project.name,
    tasks,
    delays: findDelays(tasks, date),
    shifts,
    dayStartIso,
    dayEndIso,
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
