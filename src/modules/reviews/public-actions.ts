"use server";

import { revalidatePath } from "next/cache";
import { env } from "@/env";
import { requireRole } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { siteUrl } from "@/lib/site-url";
import { contentFromDb } from "@/modules/content/source";
import { guardSubmission, limit } from "@/modules/forms/guard";
import type { FormState } from "@/modules/forms/types";
import { zodFieldErrors } from "@/modules/forms/zod";
import { getStrings } from "@/modules/site/site-queries";
import { makeReviewSchema, reviewFormObject } from "./fields";
import { notifyReviewReceived } from "./notify";
import { verifyReviewPhoto } from "./photo";
import { portalClient } from "./portal";
import { clientReviewStatus, findReviewRequest, ReviewRequestError, submitClientReview } from "./requests";

/**
 * A client's review, from their personal link (/review/<token>) or the client portal. Both land
 * in Admin → Testimonials as pending and are never published without the owner's approval.
 */

function logStoreFailure(err: unknown) {
  // No error message: driver errors echo the query params, which hold the client's words.
  const e = err as { code?: string; cause?: { code?: string } };
  console.error(JSON.stringify({ event: "review.store_failed", code: e?.cause?.code ?? e?.code ?? null, at: new Date().toISOString() }));
}

/** Through the emailed link: same bot checks as the other public forms, then the link is used up. */
export async function submitReviewByLink(_prev: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") ?? "");
  const s = await getStrings();
  if (!contentFromDb()) return { status: "error", message: s["review.err.link"] };
  const found = await findReviewRequest(getDb(), token);
  if (!found || found.state !== "open") return { status: "error", message: s["review.err.link"] };
  const guard = await guardSubmission("review", fd);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", ref: "OK" };

  const parsed = makeReviewSchema(s).safeParse(reviewFormObject(fd));
  if (!parsed.success) return { status: "error", message: s["review.err.fields"], fieldErrors: zodFieldErrors(parsed.error) };
  const v = parsed.data;
  const photo = await verifyReviewPhoto(v.photo, found.request.id, v.name);
  if (!photo.ok) return { status: "error", message: s["review.err.fields"], fieldErrors: { photo: s["review.err.photo"] } };
  try {
    const done = await submitClientReview(getDb(), { token }, { ...v, publicConsent: v.consent, photo: photo.photo });
    await notifyReviewReceived({ client: done.client, name: v.name, rating: v.rating, quote: v.quote, publicConsent: v.consent, via: "link", testimonialId: done.testimonial.id });
  } catch (err) {
    if (err instanceof ReviewRequestError) return { status: "error", message: s["review.err.link"] };
    logStoreFailure(err);
    return { status: "error", message: s["review.err.save"] };
  }
  return { status: "success", ref: "OK" };
}

/** From the client portal: signed in, so no Turnstile; a per-account limit instead. */
export async function submitReviewFromPortal(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await requireRole("client", "/portal/review");
  const s = await getStrings();
  const client = await portalClient(getDb(), session.user.id, String(fd.get("clientId") ?? ""));
  if (!client) return { status: "error", message: s["review.err.link"] };
  // One review per ask: once it is in (and no new link is open), a resend is a no-op.
  const status = await clientReviewStatus(getDb(), client.id, { secret: env().authSecret, base: siteUrl() });
  if (status.review && !status.open) return { status: "success", ref: "OK" };
  const rl = await limit(`form:review-portal:${session.user.id}`, 5, 10 * 60 * 1000);
  if (!rl.ok) return { status: "error", message: s["review.err.save"] };

  const parsed = makeReviewSchema(s).safeParse(reviewFormObject(fd));
  if (!parsed.success) return { status: "error", message: s["review.err.fields"], fieldErrors: zodFieldErrors(parsed.error) };
  const v = parsed.data;
  const photo = await verifyReviewPhoto(v.photo, `c-${client.id}`, v.name);
  if (!photo.ok) return { status: "error", message: s["review.err.fields"], fieldErrors: { photo: s["review.err.photo"] } };
  try {
    const done = await submitClientReview(getDb(), { clientId: client.id }, { ...v, publicConsent: v.consent, photo: photo.photo });
    await notifyReviewReceived({ client: done.client, name: v.name, rating: v.rating, quote: v.quote, publicConsent: v.consent, via: "portal", testimonialId: done.testimonial.id });
  } catch (err) {
    logStoreFailure(err);
    return { status: "error", message: s["review.err.save"] };
  }
  revalidatePath("/portal");
  return { status: "success", ref: "OK" };
}
