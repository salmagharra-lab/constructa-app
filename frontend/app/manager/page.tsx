import Link from "next/link";
import { getTranslations } from "next-intl/server";
import ErrorBanner from "@/components/ErrorBanner";
import Icon from "@/components/Icon";
import Hero from "@/components/manager/Hero";
import ManagerShell from "@/components/manager/ManagerShell";
import Overview, { type OverviewData } from "@/components/manager/Overview";
import ProjectFields from "@/components/manager/ProjectFields";
import { requireRole } from "@/lib/auth";
import { backendGet } from "@/lib/backend";
import type { Project } from "@/lib/types";
import { createProject } from "./actions";

export default async function ManagerHome({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { db, profile, token } = await requireRole("manager");
  const t = await getTranslations("manager");
  const { error } = await searchParams;

  const [{ data: projects }, overview] = await Promise.all([
    db
      .from("projects")
      .select("*")
      .eq("owner_id", profile.id)
      .order("created_at", { ascending: false })
      .returns<Project[]>(),
    backendGet<OverviewData>("/api/overview", token),
  ]);

  return (
    <ManagerShell name={profile.full_name}>
      <ErrorBanner code={error} />
      <Hero name={profile.full_name} />
      {overview && <Overview data={overview} />}
      <section aria-labelledby="projects-title">
        <h2 id="projects-title" className="h2 text-xl">
          <Icon name="domain" className="size-6 text-accent" />
          {t("projects")}
        </h2>
        {!projects?.length ? (
          <p className="card text-muted">{t("noProjects")}</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/manager/projects/${p.id}`} className="card relative flex items-center gap-4 overflow-hidden hover:shadow-md">
                  <span aria-hidden className="absolute inset-y-0 start-0 w-1.5 bg-accent" />
                  <span className="icon-box">
                    <Icon name="domain" className="size-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-semibold">{p.name}</span>
                    <span className="block truncate text-sm text-muted">{p.address || "—"}</span>
                    <span className="block text-xs font-semibold text-muted">
                      {t("radius")}: {p.radius_m}
                    </span>
                  </span>
                  <Icon name="chevron_right" className="size-6 text-muted rtl:rotate-180" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-labelledby="new-project">
        <h2 id="new-project" className="h2">
          <Icon name="add_circle" className="size-6 text-accent" />
          {t("newProject")}
        </h2>
        <form action={createProject} className="space-y-4">
          <ProjectFields />
          <button className="btn-primary">{t("create")}</button>
        </form>
      </section>
    </ManagerShell>
  );
}
