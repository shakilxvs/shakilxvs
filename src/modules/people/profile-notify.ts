import "server-only";
import { eq } from "drizzle-orm";
import { ownerAlertRecipients } from "@/modules/email/alert-recipient";
import type { Db } from "@/lib/db";
import { users, type PendingProfile } from "@/lib/db/schema";
import { siteUrl } from "@/lib/site-url";
import { sendEmail } from "@/modules/email";
import type { MemberRow } from "./hub";

/**
 * Profile emails: "submitted" (member + every admin address) when a member sends their profile
 * or changes for approval, "approved" (member + every admin address) when the owner approves
 * it. The sender applies the owner's wording from Admin → Email → Templates. Never throws: a mail problem must not undo
 * a saved profile. Errors log without addresses.
 */

const FIELD_LABELS: [keyof PendingProfile, string][] = [
  ["name", "Name"],
  ["handle", "Handle"],
  ["location", "Location"],
  ["bio", "Bio"],
  ["focus", "Focus areas"],
  ["skills", "Skills"],
  ["technologies", "Technologies"],
  ["experience", "Experience"],
  ["projects", "Projects"],
  ["socials", "Social links"],
  ["photo", "Photo"],
  ["visibility", "Visibility"],
];

/** Labels of the fields the draft changes compared with the live profile. */
export function changedFields(live: MemberRow, draft: PendingProfile): string[] {
  const liveValues = live as unknown as Record<string, unknown>;
  return FIELD_LABELS.filter(([k]) => draft[k] !== undefined && JSON.stringify(draft[k] ?? null) !== JSON.stringify(liveValues[k] ?? null)).map(([, l]) => l);
}

/** Where the approved profile shows, in a sentence. */
export function whereItShows(visibility: string, handle: string, base = siteUrl()): string {
  if (visibility === "public" || visibility === "unlisted") return `It's live at ${base.replace(/^https?:\/\//, "")}/team/${handle}.`;
  if (visibility === "team") return "Your teammates can see it in the team hub.";
  return "It's saved but hidden, so only you and the owner can see it.";
}

async function memberEmail(db: Db, userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  return u?.email ?? null;
}

async function sendAll(jobs: Promise<unknown>[], event: string) {
  const results = await Promise.allSettled(jobs);
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed) console.error(JSON.stringify({ event, failed, total: jobs.length }));
}

/** After a member sends their profile (or changes) for approval. `before` is the row before the save. */
export async function notifyProfileSubmitted(db: Db, before: MemberRow, draft: PendingProfile): Promise<void> {
  try {
    const base = siteUrl();
    const what = before.approvedAt ? "profile changes" : "profile";
    const to = await memberEmail(db, before.userId);
    const changed = changedFields(before, draft);
    await sendAll(
      [
        ...(to ? [sendEmail({ template: "profile-submitted", to, props: { name: draft.name, what, url: `${base}/hub/profile` } })] : []),
        ...(await ownerAlertRecipients()).map((admin) =>
          sendEmail({
            template: "profile-review-alert",
            to: admin,
            props: { name: draft.name, what, handle: draft.handle, changed, url: `${base}/admin/people/${before.id}` },
          }),
        ),
      ],
      "profile.submit_email_failed",
    );
  } catch (err) {
    console.error(JSON.stringify({ event: "profile.submit_email_failed", error: (err as Error).name }));
  }
}

/** After the owner approves a profile (or changes). `firstApproval`: the member had none before. */
export async function notifyProfileApproved(
  db: Db,
  p: { id: string; userId: string | null; name: string; handle: string; visibility: string },
  opts: { firstApproval: boolean; approverId: string },
): Promise<void> {
  try {
    const base = siteUrl();
    const [approver] = await db.select({ name: users.name }).from(users).where(eq(users.id, opts.approverId)).limit(1);
    const listed = p.visibility === "public" || p.visibility === "unlisted";
    const what = opts.firstApproval ? "profile" : "profile changes";
    const where = whereItShows(p.visibility, p.handle, base);
    const to = await memberEmail(db, p.userId);
    await sendAll(
      [
        ...(to
          ? [sendEmail({ template: "profile-approved", to, props: { name: p.name, what, where, url: listed ? `${base}/team/${p.handle}` : `${base}/hub/profile` } })]
          : []),
        ...(await ownerAlertRecipients()).map((admin) =>
          sendEmail({
            template: "profile-approved-alert",
            to: admin,
            props: { name: p.name, what, approver: approver?.name || "The owner", where, url: `${base}/admin/people/${p.id}` },
          }),
        ),
      ],
      "profile.approve_email_failed",
    );
  } catch (err) {
    console.error(JSON.stringify({ event: "profile.approve_email_failed", error: (err as Error).name }));
  }
}
