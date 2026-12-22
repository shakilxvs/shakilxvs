import "server-only";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { inquiries, media, people, users } from "@/lib/db/schema";
import { clients } from "@/modules/payments/schema";
import { applications } from "@/modules/recruitment/db-schema";
import type { EmailSignature } from "../../../emails/_components/signature";
import { normalize, type Block } from "./rich";
import { emailCompositions, emailSignatures, type CompositionKind, type EmailAttachment } from "./schema";
import { MAX_ATTACHMENT_BYTES } from "./send";
import type { SignatureForm } from "./composer-schema";

/** Data access for the composer: signatures, drafts and saved templates, and the contact list. */

export type SignatureRow = typeof emailSignatures.$inferSelect;
export type CompositionRow = typeof emailCompositions.$inferSelect;

export function toEmailSignature(s: SignatureRow): EmailSignature {
  return {
    fullName: s.fullName,
    title: s.title,
    company: s.company,
    imageUrl: s.imageUrl,
    imageShape: s.imageShape,
    phone: s.phone,
    email: s.email,
    website: s.website,
    links: s.links,
    socials: s.socials,
  };
}

export function listSignatures(db: Db): Promise<SignatureRow[]> {
  return db.select().from(emailSignatures).orderBy(desc(emailSignatures.isDefault), asc(emailSignatures.label));
}

export async function getSignature(db: Db, id: string): Promise<SignatureRow | null> {
  const [row] = await db.select().from(emailSignatures).where(eq(emailSignatures.id, id)).limit(1);
  return row ?? null;
}

/** Saves a signature. Making one the default clears the flag on the others in the same transaction. */
export async function saveSignature(db: Db, actorId: string, input: SignatureForm): Promise<string> {
  const { id, ...values } = input;
  return db.transaction(async (tx) => {
    if (values.isDefault) {
      await tx.update(emailSignatures).set({ isDefault: false }).where(id ? and(eq(emailSignatures.isDefault, true), ne(emailSignatures.id, id)) : eq(emailSignatures.isDefault, true));
    }
    if (id) {
      const [row] = await tx.update(emailSignatures).set(values).where(eq(emailSignatures.id, id)).returning({ id: emailSignatures.id });
      if (!row) throw new Error("not_found");
      return row.id;
    }
    // The first signature becomes the default on its own.
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(emailSignatures);
    const [row] = await tx
      .insert(emailSignatures)
      .values({ ...values, isDefault: values.isDefault || n === 0, createdBy: actorId })
      .returning({ id: emailSignatures.id });
    return row!.id;
  });
}

export async function deleteSignature(db: Db, id: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [gone] = await tx.delete(emailSignatures).where(eq(emailSignatures.id, id)).returning({ isDefault: emailSignatures.isDefault });
    if (!gone) return false;
    if (gone.isDefault) {
      const [next] = await tx.select({ id: emailSignatures.id }).from(emailSignatures).orderBy(asc(emailSignatures.createdAt)).limit(1);
      if (next) await tx.update(emailSignatures).set({ isDefault: true }).where(eq(emailSignatures.id, next.id));
    }
    return true;
  });
}

export async function makeDefaultSignature(db: Db, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(emailSignatures).set({ isDefault: false }).where(eq(emailSignatures.isDefault, true));
    await tx.update(emailSignatures).set({ isDefault: true }).where(eq(emailSignatures.id, id));
  });
}

// ---------------------------------------------------------------- drafts and templates

export function listCompositions(db: Db, kind: CompositionKind): Promise<CompositionRow[]> {
  return db
    .select()
    .from(emailCompositions)
    .where(and(eq(emailCompositions.kind, kind), ne(emailCompositions.state, "cancelled")))
    .orderBy(desc(emailCompositions.updatedAt))
    .limit(100);
}

export async function getComposition(db: Db, id: string, kind?: CompositionKind): Promise<CompositionRow | null> {
  const [row] = await db
    .select()
    .from(emailCompositions)
    .where(kind ? and(eq(emailCompositions.id, id), eq(emailCompositions.kind, kind)) : eq(emailCompositions.id, id))
    .limit(1);
  return row ?? null;
}

export type CompositionInput = {
  name?: string;
  subject: string;
  preheader: string;
  toList?: string[];
  ccList?: string[];
  bccList?: string[];
  body: Block[];
  signatureId: string | null;
  attachments?: { filename: string; url: string; bytes: number }[];
};

/** Creates or updates a draft or template; returns its id. An id of the other kind is not touched. */
export async function saveComposition(db: Db, actorId: string, kind: CompositionKind, id: string | null, input: CompositionInput): Promise<string | null> {
  const values = { ...input, body: normalize(input.body) };
  if (id) {
    const [row] = await db
      .update(emailCompositions)
      .set(values)
      .where(and(eq(emailCompositions.id, id), eq(emailCompositions.kind, kind), eq(emailCompositions.state, "open")))
      .returning({ id: emailCompositions.id });
    return row?.id ?? null;
  }
  const [row] = await db.insert(emailCompositions).values({ ...values, kind, createdBy: actorId }).returning({ id: emailCompositions.id });
  return row!.id;
}

export async function deleteComposition(db: Db, id: string, kind: CompositionKind): Promise<boolean> {
  const rows = await db
    .delete(emailCompositions)
    .where(and(eq(emailCompositions.id, id), eq(emailCompositions.kind, kind), ne(emailCompositions.state, "scheduled")))
    .returning({ id: emailCompositions.id });
  return rows.length > 0;
}

/** Marks a sent-later draft as scheduled, keeping it so it can be cancelled before its time. */
export async function markScheduled(db: Db, id: string, providerMessageId: string, at: Date) {
  await db.update(emailCompositions).set({ state: "scheduled", providerMessageId, scheduledFor: at }).where(eq(emailCompositions.id, id));
}

export async function markCancelled(db: Db, id: string) {
  await db.update(emailCompositions).set({ state: "cancelled" }).where(eq(emailCompositions.id, id));
}

// ---------------------------------------------------------------- contacts

export type Contact = { name: string; email: string; sub: string };

/**
 * People the composer suggests while typing an address: clients, open inquiries, applicants and
 * active team members. Admin-only (the page checks); each address appears once.
 */
export async function contactDirectory(db: Db): Promise<Contact[]> {
  const [cl, inq, app, team] = await Promise.all([
    db.select({ name: clients.name, email: clients.email, sub: clients.company }).from(clients).where(isNull(clients.archivedAt)).orderBy(asc(clients.name)).limit(500),
    db.select({ name: inquiries.name, email: inquiries.email, sub: inquiries.company }).from(inquiries).where(isNull(inquiries.archivedAt)).orderBy(desc(inquiries.createdAt)).limit(300),
    db.select({ name: applications.name, email: applications.email, sub: applications.jobTitle }).from(applications).where(isNull(applications.archivedAt)).orderBy(desc(applications.createdAt)).limit(200),
    db.select({ name: people.name, email: users.email, sub: people.role }).from(people).innerJoin(users, eq(users.id, people.userId)).where(eq(people.status, "active")).orderBy(asc(people.sortOrder)).limit(100),
  ]);
  const seen = new Set<string>();
  const out: Contact[] = [];
  const add = (rows: { name: string; email: string; sub: string | null }[], kind: string) => {
    for (const r of rows) {
      const key = r.email?.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ name: r.name, email: r.email.trim(), sub: [kind, r.sub].filter(Boolean).join(" · ") });
    }
  };
  add(cl, "Client");
  add(team, "Team");
  add(inq, "Inquiry");
  add(app, "Applicant");
  return out;
}

// ---------------------------------------------------------------- attachments

/**
 * Attachments come from the media library only: each URL must be a public library file, and the
 * sizes come from the library (never from the browser). Returns an error message or the files.
 */
export async function resolveAttachments(db: Db, list: EmailAttachment[]): Promise<{ ok: true; files: EmailAttachment[] } | { ok: false; message: string }> {
  if (!list.length) return { ok: true, files: [] };
  const rows = await db
    .select({ url: media.url, bytes: media.bytes, private: media.private })
    .from(media)
    .where(inArray(media.url, list.map((a) => a.url)));
  const byUrl = new Map(rows.filter((r) => !r.private).map((r) => [r.url, r]));
  const files: EmailAttachment[] = [];
  for (const a of list) {
    const row = byUrl.get(a.url);
    if (!row) return { ok: false, message: `${a.filename} isn't in the media library any more. Remove it and attach it again.` };
    files.push({ filename: a.filename, url: a.url, bytes: row.bytes ?? 0 });
  }
  if (files.reduce((n, f) => n + f.bytes, 0) > MAX_ATTACHMENT_BYTES) return { ok: false, message: "Attachments are over 25 MB together." };
  return { ok: true, files };
}
