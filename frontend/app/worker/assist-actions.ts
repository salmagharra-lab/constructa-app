"use server";

import { createHash } from "node:crypto";
import { getLocale } from "next-intl/server";
import { ASSIST_PROMPT_VERSION, ExplanationSchema, explainTaskText, type Explanation } from "@/lib/ai/assistant";
import { anthropicClient } from "@/lib/ai/client";
import { readAiConfig } from "@/lib/ai/config";
import { runGuarded, type AiResult } from "@/lib/ai/gate";
import { requireRole } from "@/lib/auth";
import { locationPath } from "@/lib/locations";
import type { LocationRow, Task } from "@/lib/types";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Explanation of a task the signed-in worker can see, in the language of the screen. */
export async function explainTask(taskId: string): Promise<AiResult<Explanation> | null> {
  const { db, userId } = await requireRole("worker");
  if (typeof taskId !== "string" || !UUID.test(taskId)) return null;
  const ai = readAiConfig(process.env);
  if (!ai.enabled) return { status: "off" };

  // Row Level Security decides whether this worker may see the task.
  const { data: task } = await db.from("tasks").select("*").eq("id", taskId).maybeSingle<Task>();
  if (!task) return null;
  const { data: locations } = await db.from("locations").select("*").eq("project_id", task.project_id);

  const locale = await getLocale();
  const text = {
    title: task.title.slice(0, 200),
    instructions: task.instructions?.slice(0, 4000) ?? null,
    location: locationPath((locations ?? []) as LocationRow[], task.location_id),
  };
  const hash = createHash("sha256").update(JSON.stringify([ASSIST_PROMPT_VERSION, text])).digest("hex");

  const { data: saved } = await db
    .from("task_translations")
    .select("content, source_hash")
    .eq("task_id", taskId)
    .eq("user_id", userId)
    .eq("language", locale)
    .maybeSingle<{ content: unknown; source_hash: string }>();
  if (saved?.source_hash === hash) {
    const parsed = ExplanationSchema.safeParse(saved.content);
    if (parsed.success) return { status: "ok", value: parsed.data };
  }

  const result = await runGuarded({
    enabled: true,
    claim: async () => {
      const { error } = await db.rpc("claim_ai_request", { p_project: task.project_id, p_feature: "task_assist" });
      return error ? error.message : null;
    },
    call: () => explainTaskText(anthropicClient(ai.apiKey), text, locale, ai.model),
    log: (message) => console.error(message),
  });

  if (result.status === "ok") {
    const { error } = await db
      .from("task_translations")
      .upsert({ task_id: taskId, user_id: userId, language: locale, source_hash: hash, content: result.value });
    if (error) console.error("saving the explanation failed:", error.message);
  }
  return result;
}
