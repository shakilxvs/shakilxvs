import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { normalizeEmail } from "@/lib/auth/roles";
import type { Db } from "@/lib/db/client";
import { upsertContact } from "@/modules/contacts/store";
import { clients, reviewRequests, testimonials, type ImageRef } from "@/lib/db/schema";
import { hashReviewToken, looksLikeReviewToken, newReviewSalt, reviewExpiry, reviewState, reviewToken, type ReviewState } from "./token";

/**
 * Client reviews over a Db (no request context), so actions, pages and tests share them.
 *
 * - The owner asks from the client's record: one personal link per ask, to the billing email.
 *   A new ask revokes the open one. A reminder resends the same link (the expiry stays).
 * - The client sends once through the link (claimed in the same statement that checks it is
 *   still open, so it can't be used twice), or from the portal (which also uses up an open link).
 * - What they send lands in Testimonials as pending (never public), linked to the client.
 */

export class ReviewRequestError extends Error {
  constructor(
    message: string,
    readonly code: "invalid" | "archived" | "closed",
  ) {
    super(message);
  }
}

type RequestRow = typeof reviewRequests.$inferSelect;
type ClientRow = typeof clients.$inferSelect;

const isOpen = (now: Date) =>
  and(isNull(reviewRequests.submittedAt), isNull(reviewRequests.revokedAt), gt(reviewRequests.expiresAt, now), eq(reviewRequests.channel, "email"));

/** The link token for a stored request (null for portal rows). */
export function tokenFor(secret: string, r: Pick<RequestRow, "id" | "salt">): string | null {
  return r.salt ? reviewToken(secret, r.id, r.salt) : null;
}

/** A new personal review link for the client's billing email. Revokes any open one. Returns the token once. */
export async function createReviewRequest(db: Db, v: { clientId: string; requestedBy: string | null; secret: string }, now = new Date()) {
  const [client] = await db.select().from(clients).where(eq(clients.id, v.clientId)).limit(1);
  if (!client) throw new ReviewRequestError("This client no longer exists.", "invalid");
  if (client.archivedAt) throw new ReviewRequestError("Restore the client before asking them for a review.", "archived");
  const id = randomUUID();
  const salt = newReviewSalt();
  const token = reviewToken(v.secret, id, salt);
  const request = await db.transaction(async (tx) => {
    await tx
      .update(reviewRequests)
      .set({ revokedAt: now })
      .where(and(eq(reviewRequests.clientId, client.id), isOpen(now)));
    const [row] = await tx
      .insert(reviewRequests)
      .values({ id, clientId: client.id, channel: "email", email: normalizeEmail(client.email), tokenHash: hashReviewToken(token), salt, requestedBy: v.requestedBy, expiresAt: reviewExpiry(now), createdAt: now })
      .returning();
    return row;
  });
  return { request, token, client };
}

/** Counts a reminder on an open request and gives back its link to resend. Null when it isn't open. */
export async function remindReviewRequest(db: Db, requestId: string, secret: string, now = new Date()) {
  const [request] = await db
    .update(reviewRequests)
    .set({ remindedAt: now, reminders: sql`${reviewRequests.reminders} + 1` })
    .where(and(eq(reviewRequests.id, requestId), isOpen(now)))
    .returning();
  if (!request) return null;
  const [client] = await db.select().from(clients).where(eq(clients.id, request.clientId)).limit(1);
  if (!client || client.archivedAt) return null;
  return { request, client, token: tokenFor(secret, request)! };
}

/** Stops an open link from working. Null when it was already used, revoked or expired. */
export async function revokeReviewRequest(db: Db, requestId: string, now = new Date()) {
  const [row] = await db
    .update(reviewRequests)
    .set({ revokedAt: now })
    .where(and(eq(reviewRequests.id, requestId), isNull(reviewRequests.submittedAt), isNull(reviewRequests.revokedAt)))
    .returning();
  return row ?? null;
}

/** The request behind a link token, its client and where it stands. Never claims it. */
export async function findReviewRequest(db: Db, token: unknown, now = new Date()) {
  if (!looksLikeReviewToken(token)) return null;
  const [row] = await db
    .select({ request: reviewRequests, client: clients })
    .from(reviewRequests)
    .innerJoin(clients, eq(clients.id, reviewRequests.clientId))
    .where(eq(reviewRequests.tokenHash, hashReviewToken(token)))
    .limit(1);
  if (!row) return null;
  // An archived client's link stops working too.
  const state: ReviewState = row.client.archivedAt && reviewState(row.request, now) === "open" ? "revoked" : reviewState(row.request, now);
  return { ...row, state };
}

export type ReviewValues = {
  rating: number;
  quote: string;
  name: string;
  role: string;
  company: string;
  publicConsent: boolean;
  photo: ImageRef | null;
};

type Source = { token: string } | { clientId: string };

/**
 * Stores a client's review as a pending testimonial linked to them, in one transaction:
 * - by link: claims the request (only while open, in one statement), else ReviewRequestError;
 * - from the portal: uses up the client's open link if there is one, else records a portal review.
 */
export async function submitClientReview(db: Db, from: Source, v: ReviewValues, now = new Date()) {
  const done = await db.transaction(async (tx) => {
    let request: RequestRow | undefined;
    let client: ClientRow | undefined;
    if ("token" in from) {
      if (!looksLikeReviewToken(from.token)) throw new ReviewRequestError("This review link is no longer active.", "closed");
      [request] = await tx
        .update(reviewRequests)
        .set({ submittedAt: now })
        .where(and(eq(reviewRequests.tokenHash, hashReviewToken(from.token)), isOpen(now)))
        .returning();
      if (!request) throw new ReviewRequestError("This review link is no longer active.", "closed");
      [client] = await tx.select().from(clients).where(eq(clients.id, request.clientId)).limit(1);
      if (!client || client.archivedAt) throw new ReviewRequestError("This review link is no longer active.", "closed");
    } else {
      [client] = await tx.select().from(clients).where(eq(clients.id, from.clientId)).limit(1);
      if (!client) throw new ReviewRequestError("This client no longer exists.", "invalid");
      [request] = await tx
        .update(reviewRequests)
        .set({ submittedAt: now })
        .where(and(eq(reviewRequests.clientId, client.id), isOpen(now)))
        .returning();
      if (!request) {
        [request] = await tx
          .insert(reviewRequests)
          .values({ id: randomUUID(), clientId: client.id, channel: "portal", email: normalizeEmail(client.email), expiresAt: now, submittedAt: now, createdAt: now })
          .returning();
      }
    }
    const [testimonial] = await tx
      .insert(testimonials)
      .values({
        quote: v.quote,
        name: v.name,
        role: v.role,
        company: v.company,
        rating: v.rating,
        photo: v.photo,
        publicConsent: v.publicConsent,
        // A known client: the "verified" badge, and their billing email (private) for the owner.
        verified: true,
        contactEmail: client.email,
        source: `review:${request.id}`,
        status: "draft",
        pending: true,
        givenAt: now,
        // Last in the list until the owner moves it.
        sortOrder: 100000,
      })
      .returning();
    await tx.update(reviewRequests).set({ testimonialId: testimonial.id }).where(eq(reviewRequests.id, request.id));
    return { request: { ...request, testimonialId: testimonial.id }, testimonial, client };
  });
  await upsertContact(db, { email: done.client.email, name: done.client.name, phone: done.client.phone, type: "client", source: "review" });
  return done;
}

export type ReviewStatus = {
  /** The latest ask or portal review, with where it stands. */
  latest: (RequestRow & { state: ReviewState }) | null;
  /** The open link (to copy or remind), when there is one. */
  open: (RequestRow & { url: string }) | null;
  /** The testimonial they sent last, and its standing in Testimonials. */
  review: { id: string; status: "draft" | "published" | "archived"; pending: boolean; publicConsent: boolean; submittedAt: Date } | null;
};

/** What the client record and the portal show about reviews for one client. */
export async function clientReviewStatus(db: Db, clientId: string, opts: { secret: string; base: string }, now = new Date()): Promise<ReviewStatus> {
  const rows = await db
    .select({ request: reviewRequests, t: { id: testimonials.id, status: testimonials.status, pending: testimonials.pending, publicConsent: testimonials.publicConsent } })
    .from(reviewRequests)
    .leftJoin(testimonials, eq(testimonials.id, reviewRequests.testimonialId))
    .where(eq(reviewRequests.clientId, clientId))
    .orderBy(desc(reviewRequests.createdAt))
    .limit(20);
  const latest = rows[0] ? { ...rows[0].request, state: reviewState(rows[0].request, now) } : null;
  const openRow = rows.find((r) => r.request.channel === "email" && reviewState(r.request, now) === "open")?.request ?? null;
  const token = openRow ? tokenFor(opts.secret, openRow) : null;
  const sent = rows.find((r) => r.request.submittedAt && r.t?.id);
  return {
    latest,
    open: openRow && token ? { ...openRow, url: `${opts.base.replace(/\/+$/, "")}/review/${token}` } : null,
    review: sent?.t ? { ...sent.t, submittedAt: sent.request.submittedAt! } : null,
  };
}

/** The client a testimonial came from (Admin → Testimonials links to their record). */
export async function reviewClients(db: Db): Promise<Map<string, { id: string; name: string; company: string }>> {
  const rows = await db
    .select({ testimonialId: reviewRequests.testimonialId, id: clients.id, name: clients.name, company: clients.company })
    .from(reviewRequests)
    .innerJoin(clients, eq(clients.id, reviewRequests.clientId))
    .where(sql`${reviewRequests.testimonialId} is not null`);
  return new Map(rows.map((r) => [r.testimonialId!, { id: r.id, name: r.name, company: r.company }]));
}
