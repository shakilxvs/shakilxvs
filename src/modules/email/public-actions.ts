"use server";

import { z } from "zod";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { audit } from "@/modules/audit";
import { contentFromDb } from "@/modules/content/source";
import { guardSubmission } from "@/modules/forms/guard";
import type { FormState } from "@/modules/forms/types";
import { startSubscription } from "./subscribe";
import { confirmSubscription, unsubscribeHash } from "./subscribers";
import { verifyUnsubscribeToken } from "./tokens";

/**
 * Public email actions: newsletter sign-up (footer), confirming it, and unsubscribing.
 * Sign-up always answers the same way, so it can't be used to learn who is subscribed.
 */

const emailField = z.email({ error: "Add a valid email address." }).max(200);
const CHECK_INBOX = "Almost there: check your inbox and press the button to confirm.";

export async function subscribe(_prev: FormState, fd: FormData): Promise<FormState> {
  const guard = await guardSubmission("subscribe", fd, { turnstile: false });
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", message: CHECK_INBOX };
  const parsed = emailField.safeParse(String(fd.get("email") ?? "").trim());
  if (!parsed.success) return { status: "error", message: "Add a valid email address.", fieldErrors: { email: "Add a valid email address." } };
  if (fd.get("consent") !== "on") {
    return { status: "error", message: "Tick the box to agree to updates.", fieldErrors: { consent: "Tick the box to agree to updates." } };
  }
  if (!contentFromDb()) return { status: "error", message: "Sign-ups open soon. Please try again later." };
  const result = await startSubscription({ email: parsed.data, source: "footer" });
  if (result === "error") return { status: "error", message: "We couldn't sign you up just now. Please try again later." };
  return { status: "success", message: CHECK_INBOX };
}

export async function confirmSubscriptionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("t") ?? "");
  const db = getDb();
  const r = await confirmSubscription(db, token);
  if (!r.ok) {
    return {
      status: "error",
      message: r.reason === "expired" ? "This link has expired. Sign up again and we'll send a fresh one." : "This link isn't valid. It may have been used already.",
    };
  }
  await audit(db, { action: "subscriber.confirm", entity: "subscriber", entityId: r.id });
  return { status: "success", message: "You're subscribed. Thanks!" };
}

export async function unsubscribeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const v = verifyUnsubscribeToken(String(fd.get("t") ?? ""), env().authSecret);
  if (!v) return { status: "error", message: "This unsubscribe link isn't valid. Reply to any of our emails and we'll remove you by hand." };
  const db = getDb();
  const r = await unsubscribeHash(db, v.addressHash, v.domain);
  await audit(db, { action: "email.unsubscribe", entity: "email_suppression", entityId: r.suppressionId, diff: { via: "page" } });
  return { status: "success", message: "You're unsubscribed. You won't get any more updates from us." };
}
