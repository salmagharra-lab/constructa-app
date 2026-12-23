/** The hard hat mark, orange box on navy (or the other way round on light backgrounds). */
export default function Logo({ className = "size-10", dark = false }: { className?: string; dark?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-lg ${dark ? "bg-navy text-accent" : "bg-accent text-navy"} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-3/5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5" />
        <path d="M14 6a6 6 0 0 1 6 6v3" />
        <path d="M4 15v-3a6 6 0 0 1 6-6" />
        <rect x="2" y="15" width="20" height="4" rx="1" />
      </svg>
    </span>
  );
}
