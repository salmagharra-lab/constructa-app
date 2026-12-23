import { notFound } from "next/navigation";
import ManagerShell from "@/components/manager/ManagerShell";
import { requireRole } from "@/lib/auth";
import { localDateString } from "@/lib/time";

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { db, profile } = await requireRole("manager");
  const [{ data: projects }, { data: open }, { data: late }] = await Promise.all([
    db.from("projects").select("id, name").eq("owner_id", profile.id).order("name").returns<{ id: string; name: string }[]>(),
    db.from("attendance").select("user_id").eq("project_id", id).is("check_out_at", null).returns<{ user_id: string }[]>(),
    db.from("tasks").select("id").eq("project_id", id).eq("status", "open").lt("due_date", localDateString()).returns<{ id: string }[]>(),
  ]);
  const project = projects?.find((p) => p.id === id);
  if (!project) notFound();

  return (
    <ManagerShell name={profile.full_name} project={project} projects={projects ?? []} onSite={open?.length ?? 0} overdue={late?.length ?? 0}>
      {children}
    </ManagerShell>
  );
}
