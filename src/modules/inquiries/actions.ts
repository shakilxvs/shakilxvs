"use server";

import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { zodFieldErrors } from "@/modules/forms/zod";
import { guardSubmission } from "@/modules/forms/guard";
import { recordSubmission } from "@/modules/forms/record";
import type { FormState } from "@/modules/forms/types";
import { briefFromFormData, briefSchema } from "./schema";
import { storeInquiry } from "./store";

/**
 * Contact page: multi-step project brief. Validates, rate limits, checks Turnstile, records,
 * and (when the database is the source) saves it to the inbox. A failed save is logged and the
 * sender still gets their confirmation: never lose the confirmation screen over a storage error.
 */
export async function submitBrief(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardSubmission("contact", formData);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", ref: "OK" };

  const parsed = briefSchema.safeParse(briefFromFormData(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: "Some answers need a look.",
      fieldErrors: zodFieldErrors(parsed.error),
    };
  }
  const { ref } = await recordSubmission("contact", parsed.data);
  if (contentFromDb()) {
    try {
      await storeInquiry(getDb(), parsed.data, ref);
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
  return { status: "success", ref };
}
