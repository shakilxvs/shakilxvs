/** Dates are stored as ISO strings and shown in one fixed, locale-stable format. */
const fmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function formatDate(iso: string) {
  return fmt.format(new Date(iso));
}
