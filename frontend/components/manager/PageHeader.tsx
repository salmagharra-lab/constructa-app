/** White title card at the top of a manager page: small path line, title with an orange bar, actions. */
export default function PageHeader({ path, title, badge, children }: { path: string; title: string; badge?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-muted">
          <bdi>{path}</bdi> <span aria-hidden>›</span> <span className="text-accent-strong">{title}</span>
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <span aria-hidden className="h-7 w-2.5 rounded-sm bg-accent" />
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
          {badge}
        </div>
      </div>
      {children && (
        <div data-no-print className="flex flex-wrap items-center gap-2">
          {children}
        </div>
      )}
    </div>
  );
}
