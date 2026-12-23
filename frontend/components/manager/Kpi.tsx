import Icon from "@/components/Icon";
import type { IconName } from "@/components/iconPaths";

/** One number card: label, big number, icon box and a line below. */
export default function Kpi({
  label,
  value,
  suffix,
  icon,
  tone = "navy",
  edge = false,
  children,
}: {
  label: string;
  value: string;
  suffix?: string;
  icon: IconName;
  tone?: "navy" | "go" | "accent" | "alert";
  edge?: boolean;
  children?: React.ReactNode;
}) {
  const box = { navy: "bg-tint-3 text-navy", go: "bg-tint text-green-700", accent: "bg-accent-soft text-accent-strong", alert: "bg-alert-soft text-alert" }[tone];
  const top = { navy: "border-t-navy", go: "border-t-go", accent: "border-t-accent", alert: "border-t-alert" }[tone];
  return (
    <div className={`card flex flex-col justify-between gap-4 ${edge ? `border-t-4 ${top}` : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <dl>
          <dt className="text-sm font-semibold text-muted">{label}</dt>
          <dd className={`mt-1 text-4xl font-bold tabular-nums ${tone === "alert" ? "text-alert" : ""}`}>
            {value}
            {suffix && <span className="ms-1 text-lg font-semibold text-muted">{suffix}</span>}
          </dd>
        </dl>
        <span className={`icon-box ${box}`}>
          <Icon name={icon} className="size-[26px]" />
        </span>
      </div>
      {children && <div className="text-xs font-semibold text-muted">{children}</div>}
    </div>
  );
}

export function Bar({ pct, tone }: { pct: number; tone?: "go" | "accent" | "navy" }) {
  const color = tone ?? (pct >= 90 ? "go" : pct >= 30 ? "accent" : "navy");
  return (
    <div aria-hidden className="h-3 w-full overflow-hidden rounded-full bg-tint-4">
      <div className={`h-full rounded-full ${{ go: "bg-go", accent: "bg-accent", navy: "bg-navy-soft" }[color]}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
