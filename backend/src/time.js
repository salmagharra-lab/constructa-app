/** Today's date (yyyy-mm-dd) in the site timezone, never the server's. */
export function localToday(now = new Date(), timeZone = process.env.APP_TIMEZONE || "Asia/Jerusalem") {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
