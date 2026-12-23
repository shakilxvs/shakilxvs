import { inArray, sql, type SQL } from "drizzle-orm";
import { env } from "@/env";
import type { Db } from "@/lib/db/client";
import { contacts, settings, type ContactSource, type ContactType } from "@/lib/db/schema";
import type { ImportRow } from "./csv";
import { queueKlaviyoSync, syncable, type KlaviyoContact } from "./klaviyo";
import { cleanName, cleanPhone, isValidEmail, normalizeEmail } from "./rules";

/**
 * Writes to the contacts list. Every capture point calls upsertContact after its own save, outside
 * any transaction, and it never throws: a failed contact write is logged (without the address)
 * and the visitor's form, order or payment goes on as if nothing happened.
 *
 * One SQL statement per write (insert … on conflict do update), so the rules hold under races:
 * the type only moves up (client > applicant > general) unless the owner set it by hand, a blank
 * name or phone is filled but never overwritten, `source` stays the first place we heard from
 * them, and `last_seen_at` moves forward. `klaviyo_hold` is never in a conflict update: only the
 * owner changes it, so a held contact stays held and is never queued for Klaviyo.
 */

export type ContactInput = { email: string; name?: string | null; phone?: string | null; type: ContactType; source: ContactSource };
export type UpsertResult = "created" | "updated" | "skipped";

const rank = (col: SQL) => sql`(case ${col} when 'client' then 3 when 'applicant' then 2 else 1 end)`;

/** The conflict rules, shared by capture, import and backfill. */
const mergeSet = {
  name: sql`case when ${contacts.name} = '' then excluded.name else ${contacts.name} end`,
  phone: sql`case when ${contacts.phone} = '' then excluded.phone else ${contacts.phone} end`,
  type: sql`case when ${contacts.typeLockedByOwner} then ${contacts.type} when ${rank(sql`excluded.type`)} > ${rank(sql`${contacts.type}`)} then excluded.type else ${contacts.type} end`,
  // The first place we heard from them: an older row (backfill) wins.
  source: sql`case when excluded.created_at < ${contacts.createdAt} then excluded.source else ${contacts.source} end`,
  createdAt: sql`least(${contacts.createdAt}, excluded.created_at)`,
  lastSeenAt: sql`greatest(${contacts.lastSeenAt}, excluded.last_seen_at)`,
};

/** True when a merge would change anything but last_seen_at (import skips untouched rows). */
const mergeChanges = sql`(${contacts.name} = '' and excluded.name <> '')
  or (${contacts.phone} = '' and excluded.phone <> '')
  or (not ${contacts.typeLockedByOwner} and ${rank(sql`excluded.type`)} > ${rank(sql`${contacts.type}`)})`;

/** The columns a Klaviyo profile needs (and the hold), for `returning`. */
export const klaviyoCols = { email: contacts.email, name: contacts.name, phone: contacts.phone, type: contacts.type, source: contacts.source, hold: contacts.klaviyoHold };
export const toKlaviyo = (r: KlaviyoContact): KlaviyoContact => ({ email: r.email, name: r.name, phone: r.phone, type: r.type, source: r.source, hold: Boolean(r.hold) });
/** Returned rows → the profiles to queue, held contacts left out. Every sync path goes through it. */
export const forKlaviyo = (rows: readonly KlaviyoContact[]): KlaviyoContact[] => syncable(rows.map(toKlaviyo));

/** The owner's own admin addresses are never stored. */
export function ownerAddresses(): string[] {
  try {
    return env().ADMIN_EMAILS.map((e) => e.trim().toLowerCase());
  } catch {
    return [];
  }
}

/** Logs a failure by event and error code only: driver errors echo query params (the address). */
function logFailure(event: string, err: unknown, extra: Record<string, unknown> = {}) {
  const e = err as { code?: string; cause?: { code?: string } };
  console.error(JSON.stringify({ event, code: e?.cause?.code ?? e?.code ?? null, ...extra, at: new Date().toISOString() }));
}

/**
 * Saves or refreshes one contact. Never throws and never blocks the caller's action. Invalid
 * emails and the owner's admin addresses are skipped.
 */
export async function upsertContact(db: Db, input: ContactInput, opts: { adminEmails?: string[]; now?: Date } = {}): Promise<UpsertResult> {
  try {
    const email = normalizeEmail(input.email ?? "");
    if (!isValidEmail(email)) return "skipped";
    if ((opts.adminEmails ?? ownerAddresses()).includes(email)) return "skipped";
    const now = opts.now ?? new Date();
    const [row] = await db
      .insert(contacts)
      .values({ email, name: cleanName(input.name), phone: cleanPhone(input.phone), type: input.type, source: input.source, createdAt: now, updatedAt: now, lastSeenAt: now })
      .onConflictDoUpdate({ target: contacts.email, set: { ...mergeSet, updatedAt: sql`case when ${mergeChanges} then excluded.updated_at else ${contacts.updatedAt} end` } })
      .returning({ inserted: sql<boolean>`(xmax = 0)`, ...klaviyoCols });
    if (row) {
      const list = forKlaviyo([row]);
      if (list.length) queueKlaviyoSync(list);
    }
    return row?.inserted ? "created" : "updated";
  } catch (err) {
    logFailure("contact.upsert_failed", err, { source: input.source });
    return "skipped";
  }
}

// ---------------------------------------------------------------- import

const CHUNK = 500;

/** How many of these emails are already contacts (for the import preview). */
export async function countExisting(db: Db, emails: string[]): Promise<number> {
  let n = 0;
  for (let i = 0; i < emails.length; i += CHUNK) {
    const part = emails.slice(i, i + CHUNK);
    if (!part.length) continue;
    const rows = await db.select({ email: contacts.email }).from(contacts).where(inArray(contacts.email, part));
    n += rows.length;
  }
  return n;
}

export type ImportResult = { created: number; updated: number; unchanged: number; skipped: number };

/**
 * Imports validated rows (csv.ts planImport) with the same rules as automatic capture: new emails
 * get the row's type; known ones only fill blanks and move the type up (never past an owner's
 * choice). An import is not contact, so `last_seen_at` stays as it was for known emails.
 *
 * `hold`: new emails are kept out of Klaviyo (Admin only). Known ones keep their own hold either
 * way. `onChanged` gets only the changed rows Klaviyo may see.
 */
export async function importContacts(
  db: Db,
  rows: ImportRow[],
  opts: { adminEmails?: string[]; now?: Date; hold?: boolean; onChanged?: (rows: KlaviyoContact[]) => void } = {},
): Promise<ImportResult> {
  const hold = opts.hold ?? false;
  const owners = new Set(opts.adminEmails ?? ownerAddresses());
  const now = opts.now ?? new Date();
  const result: ImportResult = { created: 0, updated: 0, unchanged: 0, skipped: 0 };
  const seen = new Set<string>();
  const clean = rows.flatMap((r) => {
    const email = normalizeEmail(r.email);
    if (!isValidEmail(email) || owners.has(email) || seen.has(email)) {
      result.skipped++;
      return [];
    }
    seen.add(email);
    return [{ email, name: cleanName(r.name), phone: cleanPhone(r.phone), type: r.type, source: "import" as const, klaviyoHold: hold, createdAt: now, updatedAt: now, lastSeenAt: now }];
  });
  for (let i = 0; i < clean.length; i += CHUNK) {
    const part = clean.slice(i, i + CHUNK);
    const out = await db
      .insert(contacts)
      .values(part)
      .onConflictDoUpdate({
        target: contacts.email,
        set: { name: mergeSet.name, phone: mergeSet.phone, type: mergeSet.type, updatedAt: sql`excluded.updated_at` },
        setWhere: mergeChanges,
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)`, ...klaviyoCols });
    const sync = forKlaviyo(out);
    if (sync.length) opts.onChanged?.(sync);
    const created = out.filter((r) => r.inserted).length;
    result.created += created;
    result.updated += out.length - created;
    result.unchanged += part.length - out.length;
  }
  return result;
}

// ---------------------------------------------------------------- backfill

/** `settings` key recording the one-time backfill from the existing tables. */
export const CONTACTS_BACKFILL_MARKER = "contacts.backfill.v1";

type BackfillSource = { label: string; type: ContactType; select: SQL };

/**
 * One grouped SELECT per table: (email, name, phone, type, source, created_at, last_seen_at), one
 * row per lowercased email, so a single INSERT … ON CONFLICT never touches a row twice.
 */
function backfillSources(): BackfillSource[] {
  const grouped = (from: SQL, type: ContactType, source: SQL, phone: SQL = sql`''`) => sql`
    select lower(trim(email)) as email,
      coalesce((array_agg(trim(name) order by created_at desc) filter (where trim(name) <> ''))[1], '') as name,
      coalesce((array_agg(trim(phone) order by created_at desc) filter (where trim(phone) <> ''))[1], '') as phone,
      ${type}::text as type,
      (array_agg(source order by created_at asc))[1] as source,
      min(created_at) as created_at,
      max(created_at) as last_seen_at
    from (select email, name, ${phone} as phone, ${source} as source, created_at from ${from}) s
    where email is not null and position('@' in email) > 1
    group by lower(trim(email))`;
  return [
    { label: "clients", type: "client", select: grouped(sql`clients`, "client", sql`'manual'`, sql`phone`) },
    { label: "applications", type: "applicant", select: grouped(sql`applications`, "applicant", sql`'application'`) },
    {
      label: "inquiries",
      type: "general",
      select: grouped(sql`inquiries`, "general", sql`case when source = 'assistant' then 'assistant' when type = 'project' then 'inquiry' else 'contact' end`),
    },
    { label: "orders", type: "general", select: grouped(sql`orders`, "general", sql`'order'`, sql`phone`) },
    {
      label: "subscribers",
      type: "general",
      select: grouped(sql`(select email, name, created_at from subscribers where status in ('confirmed', 'unsubscribed')) sub`, "general", sql`'newsletter'`),
    },
    {
      label: "testimonials",
      type: "client",
      select: grouped(sql`(select contact_email as email, name, created_at from testimonials where contact_email is not null and contact_email <> '') t`, "client", sql`'review'`),
    },
  ];
}

export type BackfillReport = { status: "done-before" } | { status: "done"; counts: Record<string, number> };

/**
 * One-time, idempotent fill of the contacts list from the tables that already hold emails
 * (clients, applications, inquiries and assistant leads, orders, newsletter subscribers, reviews).
 * Recorded with a `settings` marker; running it again changes nothing either way (the same merge
 * rules apply). The owner's admin addresses are left out.
 */
export async function backfillContacts(db: Db, opts: { adminEmails?: string[]; force?: boolean } = {}): Promise<BackfillReport> {
  if (!opts.force) {
    const [mark] = await db.select({ key: settings.key }).from(settings).where(sql`${settings.key} = ${CONTACTS_BACKFILL_MARKER}`).limit(1);
    if (mark) return { status: "done-before" };
  }
  const owners = (opts.adminEmails ?? ownerAddresses()).map((e) => e.toLowerCase());
  const counts: Record<string, number> = {};
  await db.transaction(async (tx) => {
    for (const s of backfillSources()) {
      const notOwner = owners.length ? sql`and email not in (${sql.join(owners.map((o) => sql`${o}`), sql`, `)})` : sql``;
      const res = await tx.execute(sql`
        insert into contacts (email, name, phone, type, source, created_at, updated_at, last_seen_at)
        select email, left(name, 160), left(phone, 40), type, source, created_at, now(), last_seen_at
        from (${s.select}) src
        where email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]{2,}$' ${notOwner}
        on conflict (email) do update set
          name = ${mergeSet.name},
          phone = ${mergeSet.phone},
          type = ${mergeSet.type},
          source = ${mergeSet.source},
          created_at = ${mergeSet.createdAt},
          last_seen_at = ${mergeSet.lastSeenAt}`);
      counts[s.label] = Number((res as { rowCount?: number; affectedRows?: number }).rowCount ?? (res as { affectedRows?: number }).affectedRows ?? 0);
    }
    await tx
      .insert(settings)
      .values({ key: CONTACTS_BACKFILL_MARKER, value: { at: new Date().toISOString(), counts } })
      .onConflictDoUpdate({ target: settings.key, set: { value: { at: new Date().toISOString(), counts } } });
  });
  return { status: "done", counts };
}
