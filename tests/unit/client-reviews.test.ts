import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { clients, reviewRequests, testimonials } from "@/lib/db/schema";
import { makeReviewSchema } from "@/modules/reviews/fields";
import {
  clientReviewStatus,
  createReviewRequest,
  findReviewRequest,
  remindReviewRequest,
  reviewClients,
  ReviewRequestError,
  revokeReviewRequest,
  submitClientReview,
  type ReviewValues,
} from "@/modules/reviews/requests";
import { hashReviewToken, looksLikeReviewToken, newReviewSalt, REVIEW_TTL_DAYS, REVIEW_TTL_MS, reviewState, reviewToken, reviewUrl } from "@/modules/reviews/token";

const SECRET = "s".repeat(40);
const BASE = "https://shakilxvs.test";
const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-12-23T00:00:00Z");

describe("review link tokens", () => {
  it("are 43 url-safe characters, the same for the same request, different otherwise", () => {
    const salt = newReviewSalt();
    const a = reviewToken(SECRET, "11111111-1111-4111-8111-111111111111", salt);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(looksLikeReviewToken(a)).toBe(true);
    expect(reviewToken(SECRET, "11111111-1111-4111-8111-111111111111", salt)).toBe(a);
    expect(reviewToken(SECRET, "22222222-2222-4222-8222-222222222222", salt)).not.toBe(a);
    expect(reviewToken(SECRET, "11111111-1111-4111-8111-111111111111", newReviewSalt())).not.toBe(a);
    expect(reviewToken("t".repeat(40), "11111111-1111-4111-8111-111111111111", salt)).not.toBe(a);
    expect(newReviewSalt()).not.toBe(newReviewSalt());
  });

  it("are stored only as a sha256, and need a secret", () => {
    const tok = reviewToken(SECRET, "id", "salt");
    expect(hashReviewToken(tok)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashReviewToken(tok)).not.toContain(tok);
    expect(() => reviewToken("", "id", "salt")).toThrow();
  });

  it("refuses anything that isn't token-shaped before a database read", () => {
    for (const bad of ["", "short", "A".repeat(42), "A".repeat(44), `${"A".repeat(42)}!`, null, 42, undefined]) expect(looksLikeReviewToken(bad)).toBe(false);
  });

  it("expire after 60 days; submitted wins over revoked wins over expired", () => {
    expect(REVIEW_TTL_DAYS).toBe(60);
    expect(REVIEW_TTL_MS).toBe(60 * DAY);
    const expiresAt = new Date(T0.getTime() + REVIEW_TTL_MS);
    const r = { submittedAt: null, revokedAt: null, expiresAt };
    expect(reviewState(r, T0)).toBe("open");
    expect(reviewState(r, new Date(expiresAt.getTime() - 1))).toBe("open");
    expect(reviewState(r, expiresAt)).toBe("expired");
    expect(reviewState({ ...r, revokedAt: T0 }, T0)).toBe("revoked");
    expect(reviewState({ ...r, revokedAt: T0, submittedAt: T0 }, new Date(expiresAt.getTime() + DAY))).toBe("submitted");
    expect(reviewUrl(`${BASE}/`, "abc")).toBe(`${BASE}/review/abc`);
  });
});

describe("the review form", () => {
  const schema = makeReviewSchema();
  const good = { rating: "5", quote: "They shipped on time and explained every step clearly.", name: "Nadia", role: "", company: "", consent: "on", photo: "" };
  it("needs a 1-5 rating, a name and a few sentences; the public box is optional", () => {
    const ok = schema.safeParse(good);
    expect(ok.success && ok.data).toMatchObject({ rating: 5, consent: true, name: "Nadia" });
    expect(schema.safeParse({ ...good, consent: "" }).data?.consent).toBe(false);
    for (const rating of ["", "0", "6", "4.5", "five"]) expect(schema.safeParse({ ...good, rating }).success).toBe(false);
    expect(schema.safeParse({ ...good, name: " " }).success).toBe(false);
    expect(schema.safeParse({ ...good, quote: "Too short." }).success).toBe(false);
    expect(schema.safeParse({ ...good, quote: "x".repeat(1201) }).success).toBe(false);
  });
});

describe("review requests (PGlite)", () => {
  let db: Db;
  let acme: string;
  const values: ReviewValues = { rating: 5, quote: "Clear plans and a site our customers actually use.", name: "Nadia Rahman", role: "COO", company: "Acme", publicConsent: true, photo: null };

  async function newClient(name: string, email: string) {
    const [c] = await db.insert(clients).values({ name, email, company: `${name} Ltd` }).returning();
    return c.id;
  }

  beforeAll(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    db = pg.db;
    acme = await newClient("Acme", "Billing@Acme.example");
  });

  it("makes a hashed, personal link to the billing email that expires in 60 days", async () => {
    const { request, token } = await createReviewRequest(db, { clientId: acme, requestedBy: null, secret: SECRET }, T0);
    expect(request.email).toBe("billing@acme.example");
    expect(request.tokenHash).toBe(hashReviewToken(token));
    expect(request.tokenHash).not.toContain(token);
    expect(request.expiresAt.getTime() - T0.getTime()).toBe(60 * DAY);
    const found = await findReviewRequest(db, token, T0);
    expect(found?.state).toBe("open");
    expect(found?.client.id).toBe(acme);
    expect((await findReviewRequest(db, token, new Date(T0.getTime() + 61 * DAY)))?.state).toBe("expired");
    expect(await findReviewRequest(db, "A".repeat(43), T0)).toBeNull();
  });

  it("a new ask revokes the open one; revoke stops a link", async () => {
    const c = await newClient("Revo", "revo@example.com");
    const first = await createReviewRequest(db, { clientId: c, requestedBy: null, secret: SECRET }, T0);
    const second = await createReviewRequest(db, { clientId: c, requestedBy: null, secret: SECRET }, new Date(T0.getTime() + 1000));
    expect((await findReviewRequest(db, first.token, T0))?.state).toBe("revoked");
    expect((await findReviewRequest(db, second.token, T0))?.state).toBe("open");
    await expect(submitClientReview(db, { token: first.token }, values, T0)).rejects.toBeInstanceOf(ReviewRequestError);
    expect(await revokeReviewRequest(db, second.request.id, T0)).not.toBeNull();
    expect(await revokeReviewRequest(db, second.request.id, T0)).toBeNull();
    await expect(submitClientReview(db, { token: second.token }, values, T0)).rejects.toMatchObject({ code: "closed" });
  });

  it("a reminder resends the same link without extending it, only while open", async () => {
    const c = await newClient("Remi", "remi@example.com");
    const { request, token } = await createReviewRequest(db, { clientId: c, requestedBy: null, secret: SECRET }, T0);
    const r1 = await remindReviewRequest(db, request.id, SECRET, new Date(T0.getTime() + 7 * DAY));
    expect(r1?.token).toBe(token);
    expect(r1?.request.reminders).toBe(1);
    expect(r1?.request.expiresAt.getTime()).toBe(request.expiresAt.getTime());
    expect((await remindReviewRequest(db, request.id, SECRET, new Date(T0.getTime() + 8 * DAY)))?.request.reminders).toBe(2);
    expect(await remindReviewRequest(db, request.id, SECRET, new Date(T0.getTime() + 61 * DAY))).toBeNull();
  });

  it("works once: the review lands pending, hidden and linked to the client", async () => {
    const c = await newClient("Once", "once@example.com");
    const { token, request } = await createReviewRequest(db, { clientId: c, requestedBy: null, secret: SECRET }, T0);
    const done = await submitClientReview(db, { token }, { ...values, publicConsent: false }, new Date(T0.getTime() + DAY));
    expect(done.testimonial).toMatchObject({ pending: true, status: "draft", verified: true, publicConsent: false, rating: 5, contactEmail: "once@example.com", source: `review:${request.id}` });
    expect((await findReviewRequest(db, token, T0))?.state).toBe("submitted");
    await expect(submitClientReview(db, { token }, values, new Date(T0.getTime() + DAY))).rejects.toMatchObject({ code: "closed" });
    const [row] = await db.select().from(reviewRequests).where(eq(reviewRequests.id, request.id));
    expect(row.testimonialId).toBe(done.testimonial.id);
    expect((await reviewClients(db)).get(done.testimonial.id)?.id).toBe(c);
    expect(await remindReviewRequest(db, request.id, SECRET, T0)).toBeNull();
  });

  it("an expired link can't be used", async () => {
    const c = await newClient("Late", "late@example.com");
    const { token } = await createReviewRequest(db, { clientId: c, requestedBy: null, secret: SECRET }, T0);
    await expect(submitClientReview(db, { token }, values, new Date(T0.getTime() + 60 * DAY))).rejects.toMatchObject({ code: "closed" });
  });

  it("an archived client gets no new link, and their open link stops working", async () => {
    const c = await newClient("Gone", "gone@example.com");
    const { token } = await createReviewRequest(db, { clientId: c, requestedBy: null, secret: SECRET }, T0);
    await db.update(clients).set({ archivedAt: T0 }).where(eq(clients.id, c));
    expect((await findReviewRequest(db, token, T0))?.state).toBe("revoked");
    await expect(submitClientReview(db, { token }, values, T0)).rejects.toMatchObject({ code: "closed" });
    await expect(createReviewRequest(db, { clientId: c, requestedBy: null, secret: SECRET }, T0)).rejects.toMatchObject({ code: "archived" });
  });

  it("from the portal: uses up the open link, or records a portal review when there is none", async () => {
    const c = await newClient("Portal", "portal@example.com");
    const { token } = await createReviewRequest(db, { clientId: c, requestedBy: null, secret: SECRET }, T0);
    const viaPortal = await submitClientReview(db, { clientId: c }, values, T0);
    expect(viaPortal.request.channel).toBe("email");
    expect((await findReviewRequest(db, token, T0))?.state).toBe("submitted");
    const again = await submitClientReview(db, { clientId: c }, { ...values, quote: "A second, later review after another project together." }, new Date(T0.getTime() + DAY));
    expect(again.request).toMatchObject({ channel: "portal", tokenHash: null, salt: null });
    expect(again.testimonial.pending).toBe(true);
  });

  it("the record shows the latest ask, the open link to copy, and the review's standing", async () => {
    const c = await newClient("Status", "status@example.com");
    expect(await clientReviewStatus(db, c, { secret: SECRET, base: BASE }, T0)).toEqual({ latest: null, open: null, review: null });
    const { token } = await createReviewRequest(db, { clientId: c, requestedBy: null, secret: SECRET }, T0);
    const open = await clientReviewStatus(db, c, { secret: SECRET, base: BASE }, T0);
    expect(open.latest?.state).toBe("open");
    expect(open.open?.url).toBe(`${BASE}/review/${token}`);
    expect(open.review).toBeNull();
    const { testimonial } = await submitClientReview(db, { token }, values, T0);
    const sent = await clientReviewStatus(db, c, { secret: SECRET, base: BASE }, T0);
    expect(sent.open).toBeNull();
    expect(sent.latest?.state).toBe("submitted");
    expect(sent.review).toMatchObject({ id: testimonial.id, pending: true, status: "draft" });
    await db.update(testimonials).set({ pending: false, status: "published" }).where(eq(testimonials.id, testimonial.id));
    expect((await clientReviewStatus(db, c, { secret: SECRET, base: BASE }, T0)).review?.status).toBe("published");
  });
});
