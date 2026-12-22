import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { inquiries, people, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/client";
import { clients } from "@/modules/payments/schema";
import { applications } from "@/modules/recruitment/db-schema";
import { hashRecipient, normalizeAddress } from "./privacy";
import { subscribers, type SubscriberSource, type SuppressionReason } from "./schema";
import { suppressedHashes } from "./suppressions";

/**
 * Who an email can go to.
 *
 * Broadcast audiences are consent-based: a subscriber row with status "confirmed" (double
 * opt-in) from the matching source, or an active team member (internal mail). Every recipient
 * is checked against email_suppressions before anything is queued, and again at send time.
 *
 * Compose recipients are single existing records (client, inquiry, applicant, team member), resolved on
 * the server from their id: the admin never types an address.
 */

export const AUDIENCE_KEYS = ["subscribers", "inquiries", "shop", "team"] as const;
export type AudienceKey = (typeof AUDIENCE_KEYS)[number];

export const AUDIENCES: Record<AudienceKey, { label: string; hint: string; footer: string; sources?: SubscriberSource[] }> = {
  subscribers: {
    label: "Newsletter subscribers",
    hint: "Confirmed sign-ups from the site footer (double opt-in).",
    footer: "You're getting this because you subscribed to shakilxvs updates.",
    sources: ["footer"],
  },
  inquiries: {
    label: "Inquiry contacts who opted in",
    hint: "People who ticked “send me updates” on the brief form and confirmed.",
    footer: "You're getting this because you asked for shakilxvs updates when you sent us a brief.",
    sources: ["inquiry"],
  },
  shop: {
    label: "Shop customers who opted in",
    hint: "Customers who ticked the updates box at checkout and confirmed.",
    footer: "You're getting this because you asked for shakilxvs updates when you ordered.",
    sources: ["shop"],
  },
  team: {
    label: "Team members",
    hint: "Active team members with a sign-in account.",
    footer: "You're getting this because you're on the shakilxvs team.",
  },
};

export function isAudienceKey(v: string): v is AudienceKey {
  return (AUDIENCE_KEYS as readonly string[]).includes(v);
}

export type Candidate = { email: string; name: string; audience: AudienceKey };
export type Recipient = Candidate & { hash: string };

/**
 * Pure step shared by preview and send: normalise, de-duplicate (first audience wins), and
 * drop suppressed addresses. Any suppression reason excludes a broadcast recipient.
 */
export function filterRecipients(
  candidates: Candidate[],
  key: string,
  suppressed: ReadonlyMap<string, SuppressionReason>,
): { recipients: Recipient[]; suppressed: number; duplicates: number } {
  const seen = new Set<string>();
  const recipients: Recipient[] = [];
  let dup = 0;
  let sup = 0;
  for (const c of candidates) {
    const email = normalizeAddress(c.email);
    if (!email.includes("@")) continue;
    const hash = hashRecipient(email, key);
    if (seen.has(hash)) {
      dup++;
      continue;
    }
    seen.add(hash);
    if (suppressed.has(hash)) {
      sup++;
      continue;
    }
    recipients.push({ ...c, email, hash });
  }
  return { recipients, suppressed: sup, duplicates: dup };
}

/** Raw, consented candidates for the chosen audiences (before de-duplication and suppression). */
export async function audienceCandidates(db: Db, keys: readonly AudienceKey[]): Promise<Candidate[]> {
  const out: Candidate[] = [];
  for (const key of AUDIENCE_KEYS) {
    if (!keys.includes(key)) continue;
    const def = AUDIENCES[key];
    if (def.sources) {
      const rows = await db
        .select({ email: subscribers.email, name: subscribers.name })
        .from(subscribers)
        .where(and(eq(subscribers.status, "confirmed"), inArray(subscribers.source, def.sources)))
        .orderBy(asc(subscribers.createdAt));
      for (const r of rows) out.push({ ...r, audience: key });
    } else {
      const rows = await db
        .select({ email: users.email, name: people.name })
        .from(people)
        .innerJoin(users, eq(users.id, people.userId))
        .where(and(eq(people.status, "active"), eq(people.placeholder, false)))
        .orderBy(asc(people.sortOrder));
      for (const r of rows) out.push({ ...r, audience: key });
    }
  }
  return out;
}

/** Final recipient list for a broadcast: consented, de-duplicated, not suppressed. */
export async function resolveAudiences(db: Db, keys: readonly AudienceKey[], key: string) {
  const candidates = await audienceCandidates(db, keys);
  const hashes = candidates.map((c) => hashRecipient(c.email, key));
  const suppressed = await suppressedHashes(db, [...new Set(hashes)]);
  return filterRecipients(candidates, key, suppressed);
}

// ---------------------------------------------------------------- compose (one person)

export const RECIPIENT_KINDS = ["client", "inquiry", "applicant", "team"] as const;
export type RecipientKind = (typeof RECIPIENT_KINDS)[number];
export const RECIPIENT_LABELS: Record<RecipientKind, string> = {
  client: "Client",
  inquiry: "Inquiry contact",
  applicant: "Applicant",
  team: "Team member",
};

export type RecipientOption = { id: string; label: string; sub: string };

/** Records the compose form can pick from (no addresses in the option labels). */
export async function recipientOptions(db: Db, kind: RecipientKind): Promise<RecipientOption[]> {
  if (kind === "client") {
    const rows = await db
      .select({ id: clients.id, name: clients.name, company: clients.company })
      .from(clients)
      .where(isNull(clients.archivedAt))
      .orderBy(asc(clients.name))
      .limit(300);
    return rows.map((r) => ({ id: r.id, label: r.name, sub: r.company }));
  }
  if (kind === "inquiry") {
    const rows = await db
      .select({ id: inquiries.id, name: inquiries.name, ref: inquiries.ref, company: inquiries.company })
      .from(inquiries)
      .where(isNull(inquiries.archivedAt))
      .orderBy(asc(inquiries.name))
      .limit(300);
    return rows.map((r) => ({ id: r.id, label: r.name, sub: [r.ref, r.company].filter(Boolean).join(" · ") }));
  }
  if (kind === "applicant") {
    const rows = await db
      .select({ id: applications.id, name: applications.name, ref: applications.ref, job: applications.jobTitle })
      .from(applications)
      .where(isNull(applications.archivedAt))
      .orderBy(asc(applications.name))
      .limit(300);
    return rows.map((r) => ({ id: r.id, label: r.name, sub: `${r.ref} · ${r.job}` }));
  }
  const rows = await db
    .select({ id: people.id, name: people.name, role: people.role })
    .from(people)
    .innerJoin(users, eq(users.id, people.userId))
    .where(and(eq(people.status, "active"), isNotNull(people.userId)))
    .orderBy(asc(people.sortOrder))
    .limit(300);
  return rows.map((r) => ({ id: r.id, label: r.name, sub: r.role }));
}

/** The address behind one record, looked up on the server. */
export async function resolveRecipient(db: Db, kind: RecipientKind, id: string): Promise<{ email: string; name: string } | null> {
  if (kind === "client") {
    const [r] = await db.select({ email: clients.email, name: clients.name }).from(clients).where(eq(clients.id, id));
    return r ?? null;
  }
  if (kind === "inquiry") {
    const [r] = await db.select({ email: inquiries.email, name: inquiries.name }).from(inquiries).where(eq(inquiries.id, id));
    return r ?? null;
  }
  if (kind === "applicant") {
    const [r] = await db.select({ email: applications.email, name: applications.name }).from(applications).where(eq(applications.id, id));
    return r ?? null;
  }
  const [r] = await db
    .select({ email: users.email, name: people.name })
    .from(people)
    .innerJoin(users, eq(users.id, people.userId))
    .where(eq(people.id, id));
  return r ?? null;
}
