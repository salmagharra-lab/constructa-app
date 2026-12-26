// Location notice and data retention settings (the /privacy page).

/**
 * MVP retention parameters. These are proposals, not a legal determination: set them per project
 * and applicable law before real use. Nothing deletes data automatically yet.
 */
export const RETENTION = {
  attendanceMonths: 84, // attendance times and manual corrections, counted from the end of the project
  locationDays: 90, // check-in coordinates, then anonymized (the distance and times stay)
  photoMonths: 12, // task photos, counted from the end of the project
};

/** Placeholder address: set PRIVACY_CONTACT_EMAIL (server-only) before real use. */
export const PRIVACY_CONTACT_EMAIL = process.env.PRIVACY_CONTACT_EMAIL || "privacy@constructa.test";

/** Date the policy was last reviewed (yyyy-mm-dd). Update it whenever the policy changes. */
export const PRIVACY_UPDATED = "2026-12-26";

/** Bump it when the location notice changes in substance: every worker then sees it again. */
export const LOCATION_NOTICE_VERSION = "1";

type NoticeStore = Pick<Storage, "getItem" | "setItem">;

// Per user, so a shared phone shows the notice to each worker.
const noticeKey = (userId: string) => `constructa-location-notice:${userId}`;

/** True only if this worker accepted the current notice on this device. Unreadable storage = no. */
export function hasAcceptedLocationNotice(userId: string, store?: NoticeStore): boolean {
  try {
    return (store ?? localStorage).getItem(noticeKey(userId)) === LOCATION_NOTICE_VERSION;
  } catch {
    return false;
  }
}

export function acceptLocationNotice(userId: string, store?: NoticeStore): void {
  try {
    (store ?? localStorage).setItem(noticeKey(userId), LOCATION_NOTICE_VERSION);
  } catch {
    // Storage blocked: the notice is shown again next time.
  }
}
