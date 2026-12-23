"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { explainTask } from "@/app/worker/assist-actions";
import type { Explanation } from "@/lib/ai/assistant";
import type { AiResult } from "@/lib/ai/gate";

/** "Explain in my language". The original text of the task stays on the page. */
export default function TaskAssistant({ taskId }: { taskId: string }) {
  const t = useTranslations("task.assistant");
  const [result, setResult] = useState<AiResult<Explanation> | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  function explain() {
    start(async () => {
      setFailed(false);
      try {
        const next = await explainTask(taskId);
        setResult(next);
        setFailed(!next);
      } catch {
        setFailed(true);
      }
    });
  }

  const value = result?.status === "ok" ? result.value : null;
  return (
    <section className="card space-y-3">
      {!value && (
        <button type="button" className="btn-huge w-full border-2 border-blue-700 bg-white text-blue-800" onClick={explain} disabled={pending}>
          <span aria-hidden>💬 </span>
          {pending ? t("working") : t("explain")}
        </button>
      )}
      <div aria-live="polite" className="space-y-3">
        {failed && <p className="text-lg font-semibold text-red-800">{t("status.failed")}</p>}
        {result && result.status !== "ok" && <p className="text-lg font-semibold text-stone-800">{t(`status.${result.status}`)}</p>}
        {value && (
          <>
            <h2 className="h2">
              <span aria-hidden>💬 </span>
              {value.title}
            </h2>
            <p className="text-lg font-semibold leading-8">{value.summary}</p>
            {value.instructions && <p className="whitespace-pre-line text-lg leading-8">{value.instructions}</p>}
            <p className="text-sm text-stone-700">{t("notice")}</p>
          </>
        )}
      </div>
    </section>
  );
}
