import { dhakaDay } from "@/lib/format";
import { SAMPLES_OFF_LABEL } from "@/modules/samples/rules";

/**
 * How a role looks to the owner, in plain words (client-safe). The database keeps the finer
 * hiring statuses; the console groups them into Open, Draft and Closed, and says honestly
 * whether an open role is actually on the live site.
 */
export type RoleView = "live" | "expired" | "sample-hidden" | "draft" | "closed" | "archived";

export const ROLE_VIEW_LABELS: Record<RoleView, string> = {
  live: "Open",
  expired: "Deadline passed",
  // The row's Sample pill says what it is; the status says what the site does with it.
  "sample-hidden": SAMPLES_OFF_LABEL,
  draft: "Draft",
  closed: "Closed",
  archived: "Archived",
};

/** Closed covers every "not taking applications" status (paused, under review, filled, closed). */
export const CLOSED_STATUSES = ["closed", "paused", "under_review", "filled"] as const;

export function roleView(r: { status: string; sample: boolean; validThrough?: string | null }, showSamples: boolean, today?: string): RoleView {
  if (r.status === "archived") return "archived";
  if (r.status === "draft") return "draft";
  if (r.status === "published") {
    if (r.sample && !showSamples) return "sample-hidden";
    return deadlinePassed(r.validThrough, today) ? "expired" : "live";
  }
  return "closed";
}

/**
 * True once the last day to apply is over. The deadline is a calendar day in Dhaka: a role
 * due "2027-01-31" takes applications until midnight at the end of that day, Dhaka time.
 */
export function deadlinePassed(validThrough: string | null | undefined, today = dhakaDay()): boolean {
  return Boolean(validThrough) && (validThrough as string).slice(0, 10) < today;
}

/** A role that is on the site but not taking applications: what its public page says. */
export type RoleNotice = { status: (typeof CLOSED_STATUSES)[number] | "deadline"; date?: string };

/** The Texts key (Apply page group) for each notice. */
export const NOTICE_KEYS = {
  paused: "apply.notice.paused",
  under_review: "apply.notice.under_review",
  filled: "apply.notice.filled",
  closed: "apply.notice.closed",
  deadline: "apply.notice.deadline",
} as const;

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
