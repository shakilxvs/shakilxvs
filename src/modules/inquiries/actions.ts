"use server";

import { after } from "next/server";
import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { zodFieldErrors } from "@/modules/forms/zod";
import { guardSubmission } from "@/modules/forms/guard";
import { recordSubmission } from "@/modules/forms/record";
import type { FormState } from "@/modules/forms/types";
import { getStrings } from "@/modules/site/site-queries";
import { briefFromFormData, briefSchema } from "./schema";
import { startSubscription } from "@/modules/email/subscribe";
import { notifyInquiry } from "./notify";
import { storeInquiry } from "./store";

/**
 * Contact page: multi-step project brief. Validates, rate limits, checks Turnstile, records,
 * (when the database is the source) saves it to the inbox, then emails a confirmation to the
 * sender and an alert to the admins. A failed save is logged and the
 * sender still gets their confirmation: never lose the confirmation screen over a storage error.
 * Messages come from Admin → Strings (defaults: today's copy).
 */
export async function submitBrief(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardSubmission("contact", formData);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", ref: "OK" };

  const parsed = briefSchema.safeParse(briefFromFormData(formData));
  if (!parsed.success) {
    const s = await getStrings();
    const fieldErrors = zodFieldErrors(parsed.error);
    if (fieldErrors.consent) fieldErrors.consent = s["form.contact.err.consent"];
    return { status: "error", message: s["form.common.err.fields"], fieldErrors };
  }
  const { ref } = await recordSubmission("contact", parsed.data);
  let inquiryId: string | null = null;
  if (contentFromDb()) {
    try {
      inquiryId = await storeInquiry(getDb(), parsed.data, ref);
    } catch (err) {
      // No error message: driver errors echo the query params, which hold the sender's details.
      const e = err as { code?: string; cause?: { code?: string } };
      console.error(
        JSON.stringify({
          event: "inquiry.store_failed",
          ref,
          code: e?.cause?.code ?? e?.code ?? null,
          at: new Date().toISOString(),
        }),
      );
    }
  }
  // Emails go out after the response, so the sender isn't kept waiting on Resend.
  const data = parsed.data;
  after(() => notifyInquiry(data, ref, inquiryId));
  // Separate, optional consent for updates: double opt-in, so nothing is broadcast until confirmed.
  if (formData.get("updates") === "on" && contentFromDb()) {
    after(() => startSubscription({ email: data.email, name: data.name, source: "inquiry", sourceRef: ref }));
  }
  return { status: "success", ref };
}
