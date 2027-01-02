// The order of checks before any model call: switched on -> allowed by the usage limit -> call.
import { APIError } from "@anthropic-ai/sdk";

export type AiStatus = "ok" | "off" | "limit" | "unavailable" | "failed";
export type AiResult<T> = { status: "ok"; value: T } | { status: Exclude<AiStatus, "ok"> };

type Response = { data?: unknown; error: { message: string } | null };
type Database = { rpc(fn: string, args: Record<string, unknown>): PromiseLike<Response> };

/** Reserving one request in the database, and giving it back (migration 0007). */
export function usageLimit(db: Database, projectId: string, feature: "task_assist" | "daily_report" | "assign_suggest") {
  return {
    claim: () => db.rpc("claim_ai_request", { p_project: projectId, p_feature: feature }),
    release: (id: string) => db.rpc("release_ai_request", { p_id: id }),
  };
}

export async function runGuarded<T>(deps: {
  enabled: boolean;
  claim: () => PromiseLike<Response>;
  release: (id: string) => PromiseLike<Response>;
  call: () => Promise<T>;
  log?: (message: string) => void;
}): Promise<AiResult<T>> {
  if (!deps.enabled) return { status: "off" };
  const log = deps.log ?? (() => {});

  const claimed = await deps.claim();
  if (claimed.error) {
    if (claimed.error.message.startsWith("ai_limit")) return { status: "limit" };
    // For example the migration wasn't applied: never call the model without the limit.
    log(`ai usage claim failed: ${claimed.error.message}`);
    return { status: "unavailable" };
  }

  try {
    return { status: "ok", value: await deps.call() };
  } catch (e) {
    log(`ai call failed: ${e instanceof Error ? e.message : String(e)}`);
    // No answer or an error from the service: the request is given back. An answer that can't
    // be used (refusal, cut off) was still paid for. Before 0007 there is no id to give back.
    if (e instanceof APIError && typeof claimed.data === "string") {
      const { error } = await deps.release(claimed.data);
      if (error) log(`ai usage release failed: ${error.message}`);
    }
    return { status: "failed" };
  }
}
