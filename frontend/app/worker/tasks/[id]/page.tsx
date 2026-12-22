import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import Header from "@/components/Header";
import TaskVideo from "@/components/TaskVideo";
import CompleteTask from "@/components/worker/CompleteTask";
import PendingSync from "@/components/worker/PendingSync";
import TaskAssistant from "@/components/worker/TaskAssistant";
import { readAiConfig } from "@/lib/ai/config";
import { requireRole } from "@/lib/auth";
import { locationParts } from "@/lib/locations";
import { photoUrl } from "@/lib/neon/photos";
import { formatDateTime } from "@/lib/time";
import type { LocationRow, Task } from "@/lib/types";

export default async function WorkerTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, profile } = await requireRole("worker");
  const t = await getTranslations("task");
  const tc = await getTranslations("common");
  const tk = await getTranslations("kinds");
  const locale = await getLocale();

  const { data: task } = await db.from("tasks").select("*").eq("id", id).maybeSingle<Task>();

  let locations: LocationRow[] = [];
  if (task) {
    const { data } = await db.from("locations").select("*").eq("project_id", task.project_id);
    locations = (data ?? []) as LocationRow[];
  }

  return (
    <>
      <Header home="/worker" name={profile.full_name} />
      <main id="main" tabIndex={-1} className="mx-auto max-w-lg space-y-4 p-4 pb-16">
        <Link href={task ? `/worker?project=${task.project_id}` : "/worker"} className="btn-ghost">
          <span className="rtl:rotate-180" aria-hidden>
            ‹
          </span>
          {tc("back")}
        </Link>

        <PendingSync />

        {!task ? (
          <div className="card">{t("notFound")}</div>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-bold">{task.title}</h1>
              {task.location_id && (
                <p className="mt-2 flex flex-wrap items-center gap-2">
                  <span aria-hidden>📍</span>
                  {locationParts(locations, task.location_id).map((part, i) => (
                    <span key={i} className="rounded-lg bg-stone-200 px-3 py-1 text-base font-semibold text-stone-900">
                      {tk(part.kind)} {part.name}
                    </span>
                  ))}
                </p>
              )}
            </div>

            {task.video_url && (
              <section className="card">
                <h2 className="h2">▶ {t("video")}</h2>
                <TaskVideo url={task.video_url} label={t("openVideo")} />
                <p className="mt-3 text-sm leading-6 text-stone-800">ℹ️ {t("videoDisclaimer")}</p>
              </section>
            )}

            {task.instructions && (
              <section className="card">
                <h2 className="h2">📋 {t("instructions")}</h2>
                <p className="whitespace-pre-line text-lg leading-8">{task.instructions}</p>
              </section>
            )}

            {task.status !== "done" && readAiConfig(process.env).enabled && <TaskAssistant taskId={task.id} />}

            {task.status === "done" ? (
              <section className="card space-y-3 border-green-300 bg-green-50">
                <p className="text-xl font-bold text-green-800">
                  ✓ {t("completedAt", { time: formatDateTime(task.completed_at, locale) })}
                </p>
                {task.photo_path && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl(task.id)} alt={task.title} className="w-full rounded-xl" />
                )}
              </section>
            ) : (
              <CompleteTask taskId={task.id} projectId={task.project_id} />
            )}
          </>
        )}
      </main>
    </>
  );
}
