// The order of checks before any model call: switched on -> allowed by the usage limit -> call.

export type AiStatus = "ok" | "off" | "limit" | "unavailable" | "failed";
export type AiResult<T> = { status: "ok"; value: T } | { status: Exclude<AiStatus, "ok"> };

export async function runGuarded<T>(deps: {
  enabled: boolean;
  /** Reserves one request in the database. Returns the error message, or null when granted. */
  claim: () => Promise<string | null>;
  call: () => Promise<T>;
  log?: (message: string) => void;
}): Promise<AiResult<T>> {
  if (!deps.enabled) return { status: "off" };
  const log = deps.log ?? (() => {});

  const refused = await deps.claim();
  if (refused !== null) {
    if (refused.startsWith("ai_limit")) return { status: "limit" };
    // For example the migration wasn't applied: never call the model without the limit.
    log(`ai usage claim failed: ${refused}`);
    return { status: "unavailable" };
  }

  try {
    return { status: "ok", value: await deps.call() };
  } catch (e) {
    log(`ai call failed: ${e instanceof Error ? e.message : String(e)}`);
    return { status: "failed" };
  }
}
