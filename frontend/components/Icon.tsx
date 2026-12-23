import { ICON_PATHS, type IconName } from "./iconPaths";

/** Decorative icon (hidden from screen readers): always pair it with text or an aria-label. */
export default function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 -960 960 960" fill="currentColor" aria-hidden className={`shrink-0 ${/(^|\s)size-/.test(className) ? "" : "size-5"} ${className}`}>
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
