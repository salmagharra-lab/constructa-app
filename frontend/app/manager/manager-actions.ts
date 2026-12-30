"use server";

import { getLocale } from "next-intl/server";
import { anthropicClient } from "@/lib/ai/client";
import { readAiConfig } from "@/lib/ai/config";
import { runGuarded, type AiResult } from "@/lib/ai/gate";
import { writeBrief, type BriefText } from "@/lib/ai/manager";
import { loadAssignData } from "@/lib/assignData";
import { requireRole } from "@/lib/auth";
import { buildManagerBrief, toModelFacts, type ManagerBrief } from "@/lib/manager";
import { loadReportData } from "@/lib/reportData";

export type ManagerReport = { brief: ManagerBrief; narrative: AiResult<BriefText> };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The Manager Agent's brief for one of the manager's projects. Reads only; null when it can't be built. */
export async function runManagerAgent(projectId: string): Promise<ManagerReport | null> {
  // A Server Action can be called by anyone, so check the caller here and not only on the page.
  const { db, userId } = await requireRole("manager");
  if (typeof projectId !== "string" || !UUID.test(projectId)) return null;

  // Also checks that the project is this manager's, before anything else is read.
  const data = await loadReportData(db, userId, projectId);
  if (!data) return null;
  const assign = await loadAssignData(db, projectId, data.date, data.dayStartIso);
  if (!data.tasks && !data.shifts && !assign) return null;

  const brief = buildManagerBrief({
    date: data.date,
    projectName: data.project.name,
    tasks: data.tasks,
    shifts: data.shifts,
    assign,
    radiusM: data.project.radius_m,
    dayStartIso: data.dayStartIso,
    dayEndIso: data.dayEndIso,
    now: data.now,
  });

  const ai = readAiConfig(process.env);
  const locale = await getLocale();
  const narrative = await runGuarded({
    enabled: ai.enabled,
    claim: async () => {
      // Counted with the daily report: the same kind of request and the same limits.
      const { error } = await db.rpc("claim_ai_request", { p_project: projectId, p_feature: "daily_report" });
      return error ? error.message : null;
    },
    call: () => {
      if (!ai.enabled) throw new Error("ai disabled");
      return writeBrief(anthropicClient(ai.apiKey), toModelFacts(brief), locale, ai.model);
    },
    log: (message) => console.error(message),
  });

  return { brief, narrative };
}
