"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import Icon from "@/components/Icon";
import { explainTask } from "@/app/worker/assist-actions";
import type { Explanation } from "@/lib/ai/assistant";
import type { AiResult } from "@/lib/ai/gate";

/** "Explain in my language". The original text of the task stays on the page. */
export default function TaskAssistant({ taskId }: { taskId: string }) {
  const t = useTranslations("task.assistant");
  const [result, setResult] = useState<AiResult<Explanation> | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const value = result?.status === "ok" ? result.value : null;

  // The button disappears with the focus on it: continue from the explanation, unless the user moved on.
  useEffect(() => {
    if (value && document.activeElement === document.body) heading.current?.focus();
  }, [value]);

  function explain() {
    if (pending) return;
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

  return (
    <section className="card space-y-3">
      {!value && (
        <button
          type="button"
          className="btn-dark min-h-16 w-full text-lg aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          onClick={explain}
          aria-disabled={pending}
        >
          <Icon name="forum" className="size-6" />
          {pending ? t("working") : t("explain")}
        </button>
      )}
      <div aria-live="polite" className="space-y-3">
        {failed && <p className="text-lg font-semibold text-red-800">{t("status.failed")}</p>}
        {result && result.status !== "ok" && <p className="text-lg font-semibold text-stone-800">{t(`status.${result.status}`)}</p>}
        {value && (
          <>
            <h2 ref={heading} tabIndex={-1} className="h2">
              <Icon name="forum" className="size-6 text-accent" />
              <bdi>{value.title}</bdi>
            </h2>
            <p dir="auto" className="text-lg font-semibold leading-8">{value.summary}</p>
            {value.instructions && <p dir="auto" className="whitespace-pre-line text-lg leading-8">{value.instructions}</p>}
            <p className="text-sm text-stone-700">{t("notice")}</p>
          </>
        )}
      </div>
    </section>
  );
}
