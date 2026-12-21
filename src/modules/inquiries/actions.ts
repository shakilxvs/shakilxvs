"use server";

import { zodFieldErrors } from "@/modules/forms/zod";
import { guardSubmission } from "@/modules/forms/guard";
import { recordSubmission } from "@/modules/forms/record";
import type { FormState } from "@/modules/forms/types";
import { briefFromFormData, briefSchema } from "./schema";

/** Contact page: multi-step project brief. Validates, rate limits, checks Turnstile, records. */
export async function submitBrief(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardSubmission("contact", formData);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", ref: "OK" };

  const parsed = briefSchema.safeParse(briefFromFormData(formData));
  if (!parsed.success) {
    return { status: "error", message: "Some answers need a look.", fieldErrors: zodFieldErrors(parsed.error) };
  }
  const { ref } = await recordSubmission("contact", parsed.data);
  return { status: "success", ref };
}
