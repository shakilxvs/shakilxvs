/**
 * How a role looks to the owner, in plain words (client-safe). The database keeps the finer
 * hiring statuses; the console groups them into Open, Draft and Closed, and says honestly
 * whether an open role is actually on the live site.
 */
export type RoleView = "live" | "sample-hidden" | "draft" | "closed" | "archived";

export const ROLE_VIEW_LABELS: Record<RoleView, string> = {
  live: "Open",
  "sample-hidden": "Sample",
  draft: "Draft",
  closed: "Closed",
  archived: "Archived",
};

/** Closed covers every "not taking applications" status (paused, under review, filled, closed). */
export const CLOSED_STATUSES = ["closed", "paused", "under_review", "filled"] as const;

export function roleView(r: { status: string; sample: boolean }, showSamples: boolean): RoleView {
  if (r.status === "archived") return "archived";
  if (r.status === "draft") return "draft";
  if (r.status === "published") return r.sample && !showSamples ? "sample-hidden" : "live";
  return "closed";
}

/** The status in words on the Publish tab and in lists ("Filled" rather than "Closed" when it is). */
export function statusWords(status: string): string {
  const words: Record<string, string> = {
    draft: "Draft",
    published: "Open",
    closed: "Closed",
    paused: "Paused",
    under_review: "Under review",
    filled: "Filled",
    archived: "Archived",
  };
  return words[status] ?? status;
}
