// Accessibility settings and the details shown in the accessibility statement (/accessibility).
//
// IMPORTANT: the coordinator details below are placeholders (not real).
// Before going live, set the real accessibility coordinator in .env.local (or replace the defaults),
// as Israeli law requires the statement to include a working way to contact you about accessibility.

export const ACCESSIBILITY_COORDINATOR = {
  name: process.env.NEXT_PUBLIC_A11Y_COORDINATOR_NAME || "—",
  email: process.env.NEXT_PUBLIC_A11Y_COORDINATOR_EMAIL || "accessibility@constructa.test",
  phoneDisplay: process.env.NEXT_PUBLIC_A11Y_COORDINATOR_PHONE || "03-0000000",
};

/** Date the statement was last reviewed (yyyy-mm-dd). Update it whenever the statement changes. */
export const ACCESSIBILITY_STATEMENT_UPDATED = "2026-11-29";

export const A11Y_STORAGE_KEY = "constructa-a11y";

export type A11yPrefs = {
  text: 0 | 1 | 2 | 3; // 0 = default size, 1–3 = larger
  contrast: boolean;
  links: boolean;
  noMotion: boolean;
  readable: boolean;
};

export const DEFAULT_A11Y_PREFS: A11yPrefs = { text: 0, contrast: false, links: false, noMotion: false, readable: false };

/** Applies saved preferences before first paint, so pages don't flash. Keep in sync with applyA11yPrefs. */
export const A11Y_INIT_SCRIPT = `try{var p=JSON.parse(localStorage.getItem('${A11Y_STORAGE_KEY}')||'{}');var c=document.documentElement.classList;if([1,2,3].indexOf(p.text)>-1)c.add('a11y-text-'+p.text);if(p.contrast)c.add('a11y-contrast');if(p.links)c.add('a11y-links');if(p.noMotion)c.add('a11y-no-motion');if(p.readable)c.add('a11y-readable');}catch(e){}`;

export function applyA11yPrefs(p: A11yPrefs) {
  const c = document.documentElement.classList;
  c.remove("a11y-text-1", "a11y-text-2", "a11y-text-3");
  if (p.text) c.add(`a11y-text-${p.text}`);
  c.toggle("a11y-contrast", p.contrast);
  c.toggle("a11y-links", p.links);
  c.toggle("a11y-no-motion", p.noMotion);
  c.toggle("a11y-readable", p.readable);
}

export function readA11yPrefs(): A11yPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(A11Y_STORAGE_KEY) || "{}");
    return {
      text: [1, 2, 3].includes(raw.text) ? raw.text : 0,
      contrast: raw.contrast === true,
      links: raw.links === true,
      noMotion: raw.noMotion === true,
      readable: raw.readable === true,
    };
  } catch {
    return DEFAULT_A11Y_PREFS;
  }
}

export function saveA11yPrefs(p: A11yPrefs) {
  try {
    localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(p));
  } catch {
    // Storage blocked: settings still apply for this page view.
  }
}

export function prefersLessMotion(): boolean {
  if (typeof window === "undefined") return false;
  return (
    document.documentElement.classList.contains("a11y-no-motion") ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
