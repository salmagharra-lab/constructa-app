// Triage agent: picks the exceptions the manager should look at first and marks them
// source = "triage_agent". Plain rules (no AI, no DB access), so it works with AI switched off.
// Like the queue itself, it only flags for review: nothing is blocked, changed or saved.
import type { ExceptionItem } from "./exceptions.ts";

/**
 * An item is marked when its shift is probably missing a check-out (the hours keep growing),
 * or when the same shift raised more than one flag. Overdue tasks stay with the progress rules.
 */
export function triageExceptions(items: ExceptionItem[]): ExceptionItem[] {
  const flagsPerShift = new Map<string, number>();
  for (const { shiftId } of items) {
    if (shiftId) flagsPerShift.set(shiftId, (flagsPerShift.get(shiftId) ?? 0) + 1);
  }
  return items.map((item) =>
    item.code === "long_open_shift" || (item.shiftId && flagsPerShift.get(item.shiftId)! > 1)
      ? { ...item, source: "triage_agent" }
      : item,
  );
}
