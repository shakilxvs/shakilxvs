"use server";

import { z } from "zod";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { audit } from "@/modules/audit";
import { contentFromDb } from "@/modules/content/source";
import { guardSubmission } from "@/modules/forms/guard";
import type { FormState } from "@/modules/forms/types";
import { getStrings } from "@/modules/site/site-queries";
import { startSubscription } from "./subscribe";
import { confirmSubscription, unsubscribeHash } from "./subscribers";
import { verifyUnsubscribeToken } from "./tokens";

/**
 * Public email actions: newsletter sign-up (footer), confirming it, and unsubscribing.
 * Sign-up always answers the same way, so it can't be used to learn who is subscribed.
 */

const emailField = z.email().max(200);

/** Messages come from Admin → Strings (defaults: today's copy). */
export async function subscribe(_prev: FormState, fd: FormData): Promise<FormState> {
  const s = await getStrings();
  const checkInbox = s["form.newsletter.success"];
  const guard = await guardSubmission("subscribe", fd, { turnstile: false });
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", message: checkInbox };
  const parsed = emailField.safeParse(String(fd.get("email") ?? "").trim());
  const badEmail = s["form.newsletter.err.email"];
  if (!parsed.success) return { status: "error", message: badEmail, fieldErrors: { email: badEmail } };
  if (fd.get("consent") !== "on") {
    const noConsent = s["form.newsletter.err.consent"];
    return { status: "error", message: noConsent, fieldErrors: { consent: noConsent } };
  }
  if (!contentFromDb()) return { status: "error", message: s["form.newsletter.err.closed"] };
  const result = await startSubscription({ email: parsed.data, source: "footer" });
  if (result === "error") return { status: "error", message: s["form.newsletter.err.failed"] };
  return { status: "success", message: checkInbox };
}

export async function confirmSubscriptionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const s = await getStrings();
  const token = String(fd.get("t") ?? "");
  const db = getDb();
  const r = await confirmSubscription(db, token);
  if (!r.ok) {
    return {
      status: "error",
      message: r.reason === "expired" ? s["subscribe.confirm.err.expired"] : s["subscribe.confirm.err.invalid"],
    };
  }
  await audit(db, { action: "subscriber.confirm", entity: "subscriber", entityId: r.id });
  return { status: "success", message: s["subscribe.confirm.success"] };
}

export async function unsubscribeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const s = await getStrings();
  const v = verifyUnsubscribeToken(String(fd.get("t") ?? ""), env().authSecret);
  if (!v) return { status: "error", message: s["subscribe.unsub.err.invalid"] };
  const db = getDb();
  const r = await unsubscribeHash(db, v.addressHash, v.domain);
  await audit(db, { action: "email.unsubscribe", entity: "email_suppression", entityId: r.suppressionId, diff: { via: "page" } });
  return { status: "success", message: s["subscribe.unsub.success"] };
}
