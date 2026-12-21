"use server";

import { zodFieldErrors } from "@/modules/forms/zod";
import { guardSubmission } from "@/modules/forms/guard";
import { recordSubmission } from "@/modules/forms/record";
import type { FormState } from "@/modules/forms/types";
import { applicationFromFormData, generalApplicationSchema } from "./schema";

/**
 * Careers page: general application. Validates, rate limits, checks Turnstile, records.
 * TODO(Phase 6): store it in the `applications` table, upload the CV file (replacing the CV
 * link field), and send the confirmation and owner-notification emails.
 */
export async function submitGeneralApplication(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardSubmission("careers", formData);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", ref: "OK" };

  const parsed = generalApplicationSchema.safeParse(applicationFromFormData(formData));
  if (!parsed.success) {
    return { status: "error", message: "Some answers need a look.", fieldErrors: zodFieldErrors(parsed.error) };
  }
  const { ref } = await recordSubmission("careers", parsed.data);
  return { status: "success", ref };
}
