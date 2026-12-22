"use server";

import { after } from "next/server";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { sendEmail } from "@/modules/email";
import { zodFieldErrors } from "@/modules/forms/zod";
import { guardSubmission, limit } from "@/modules/forms/guard";
import { recordSubmission } from "@/modules/forms/record";
import type { FormState } from "@/modules/forms/types";
import { getStrings } from "@/modules/site/site-queries";
import { emailLimitKey, storeApplication } from "./applications";
import { DEPARTMENTS } from "./content";
import { applicationFromFormData, makeGeneralApplicationSchema } from "./schema";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Careers page: general application (no specific role). Validates, rate limits, checks
 * Turnstile, then stores it in the applications pipeline as a "General application" and
 * emails the confirmation. Without the database (seed mode) it is only recorded in the log.
 * The CV is a link here; role applications upload the file privately.
 */
export async function submitGeneralApplication(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardSubmission("careers", formData);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", ref: "OK" };

  const s = await getStrings();
  const parsed = makeGeneralApplicationSchema(s).safeParse(applicationFromFormData(formData));
  if (!parsed.success) {
    return { status: "error", message: s["careers.general.err.fields"], fieldErrors: zodFieldErrors(parsed.error) };
  }
  const v = parsed.data;
  if (!contentFromDb()) {
    const { ref } = await recordSubmission("careers", v);
    return { status: "success", ref };
  }

  if (!(await limit(emailLimitKey(v.email, env().authSecret), 3, DAY_MS)).ok) {
    return { status: "error", message: s["careers.general.err.email_limit"] };
  }
  const discipline = DEPARTMENTS.find((d) => d.slug === v.discipline)?.name ?? "";
  const { ref } = await storeApplication(getDb(), {
    jobId: null,
    jobTitle: "General application",
    formId: null,
    name: v.name,
    email: v.email,
    answers: [
      { key: "discipline", label: "Discipline", type: "select", value: discipline || null },
      { key: "cv", label: "CV (link)", type: "url", value: v.cvUrl },
      { key: "portfolio", label: "Portfolio, GitHub or LinkedIn", type: "url", value: v.portfolioUrl || null },
      { key: "note", label: "Note", type: "textarea", value: v.note || null },
    ],
    files: [],
  });
  after(async () => {
    try {
      await sendEmail({ template: "application-received", to: v.email, props: { name: v.name.split(/\s+/)[0], role: "General application", reference: ref }, tags: { ref } });
    } catch (err) {
      console.error(JSON.stringify({ event: "application.confirm_failed", error: (err as Error).name }));
    }
  });
  return { status: "success", ref };
}
