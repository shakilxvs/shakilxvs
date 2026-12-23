"use server";

import { after } from "next/server";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import type { AnswerSnapshot } from "@/lib/db/schema";
import { contentFromDb } from "@/modules/content/source";
import { zodFieldErrors } from "@/modules/forms/zod";
import { guardSubmission, limit } from "@/modules/forms/guard";
import { recordSubmission } from "@/modules/forms/record";
import type { FormState } from "@/modules/forms/types";
import { getStrings } from "@/modules/site/site-queries";
import { emailLimitKey, storeApplication } from "./applications";
import { DEPARTMENTS } from "./content";
import { notifyApplication } from "./notify";
import { applicationFromFormData, makeGeneralApplicationSchema } from "./schema";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Careers page: general application (no specific role). Validates, rate limits, checks
 * Turnstile, then stores it in the applications pipeline as a "General application", emails
 * the confirmation and alerts every admin. Without the database (seed mode) it is only recorded in the log.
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
  const answers: AnswerSnapshot[] = [
    { key: "discipline", label: "Discipline", type: "select", value: discipline || null },
    { key: "cv", label: "CV (link)", type: "url", value: v.cvUrl },
    { key: "portfolio", label: "Portfolio, GitHub or LinkedIn", type: "url", value: v.portfolioUrl || null },
    { key: "note", label: "Note", type: "textarea", value: v.note || null },
  ];
  const stored = await storeApplication(getDb(), {
    jobId: null,
    jobTitle: "General application",
    formId: null,
    name: v.name,
    email: v.email,
    answers,
    files: [],
  });
  // The applicant's confirmation and the admin alert, after the response; never throws.
  after(() => notifyApplication({ id: stored.id, ref: stored.ref, role: "General application", general: true, name: v.name, email: v.email, answers, files: [] }));
  return { status: "success", ref: stored.ref };
}
