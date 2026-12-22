/** Dates are stored as ISO strings and shown in one fixed, locale-stable format. */
const fmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function formatDate(iso: string) {
  return fmt.format(new Date(iso));
}

/** "2027-01-05" -> "5 Jan 2027" (date-only values, no time zone shift). Empty for missing or bad input. */
export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? "" : fmt.format(d);
}

/** Calendar day (yyyy-mm-dd) in Asia/Dhaka, the studio's zone (UTC+6, no DST). */
export function dhakaDay(now = new Date()): string {
  return new Date(now.getTime() + 6 * 3600_000).toISOString().slice(0, 10);
}

/** "Good morning" / "Good afternoon" / "Good evening" by the hour in Asia/Dhaka. */
export function dhakaGreeting(now = new Date()): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Dhaka" }).format(now));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
