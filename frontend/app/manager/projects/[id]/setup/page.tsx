import { getTranslations } from "next-intl/server";
import ErrorBanner from "@/components/ErrorBanner";
import Icon from "@/components/Icon";
import PageHeader from "@/components/manager/PageHeader";
import ProjectFields from "@/components/manager/ProjectFields";
import { requireRole } from "@/lib/auth";
import { flattenTree } from "@/lib/locations";
import { LOCATION_KINDS, type LocationRow, type Project } from "@/lib/types";
import { addLocation, deleteLocation, updateProject } from "../../../actions";

export default async function SetupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const { db } = await requireRole("manager");
  const t = await getTranslations("manager");
  const tc = await getTranslations("common");
  const tk = await getTranslations("kinds");
  const back = `/manager/projects/${id}/setup`;

  const [{ data: project }, { data: locRows }] = await Promise.all([
    db.from("projects").select("*").eq("id", id).single<Project>(),
    db.from("locations").select("*").eq("project_id", id).returns<LocationRow[]>(),
  ]);
  const locations = flattenTree(locRows ?? []);
  const hidden = (
    <>
      <input type="hidden" name="project_id" value={id} />
      <input type="hidden" name="return_to" value={back} />
    </>
  );

  return (
    <>
      <ErrorBanner code={error} />
      <PageHeader path={t("projects")} title={t("nav.hierarchy")} />

      <section className="card">
        <h2 className="h2">
          <Icon name="settings" className="size-[22px] text-accent" />
          {t("projectDetails")}</h2>
        <form action={updateProject} className="space-y-4">
          {hidden}
          {project && <ProjectFields project={project} />}
          <button className="btn-primary">{tc("save")}</button>
        </form>
      </section>

      <section className="card">
        <h2 className="h2">
          <Icon name="account_tree" className="size-[22px] text-accent" />
          {t("locations")}</h2>
        {locations.length === 0 ? (
          <p className="mb-3 text-stone-500">{t("noLocations")}</p>
        ) : (
          <ul className="mb-4 space-y-2">
            {locations.map((l) => (
              <li key={l.id} className="flex items-center gap-3 rounded-lg bg-tint p-2 ps-3" style={{ marginInlineStart: l.depth * 20 }}>
                <span className="rounded bg-tint-4 px-2 py-0.5 text-xs font-bold text-navy-soft">{tk(l.kind)}</span>
                <span className="flex-1 font-medium">{l.name}</span>
                <form action={deleteLocation}>
                  {hidden}
                  <input type="hidden" name="id" value={l.id} />
                  <button className="min-h-11 rounded-lg px-3 text-sm font-semibold text-alert hover:bg-alert-soft">{tc("delete")}</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <form action={addLocation} className="grid gap-3 sm:grid-cols-4">
          {hidden}
          <div>
            <label className="label" htmlFor="loc-kind">{t("kind")}</label>
            <select id="loc-kind" name="kind" className="input" defaultValue="floor">
              {LOCATION_KINDS.map((k) => (
                <option key={k} value={k}>
                  {tk(k)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="loc-name">{t("name")}</label>
            <input id="loc-name" name="name" required className="input" placeholder="3" />
          </div>
          <div>
            <label className="label" htmlFor="loc-parent">{t("parent")}</label>
            <select id="loc-parent" name="parent_id" className="input" defaultValue="">
              <option value="">{t("topLevel")}</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {"— ".repeat(l.depth)}
                  {tk(l.kind)} {l.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button className="btn-dark w-full"><Icon name="add_circle" />
              {t("addLocation")}</button>
          </div>
        </form>
      </section>

    </>
  );
}
