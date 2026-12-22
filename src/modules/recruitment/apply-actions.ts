"use server";

import { after } from "next/server";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { sendEmail } from "@/modules/email";
import { guardSubmission, limit } from "@/modules/forms/guard";
import { recordSubmission } from "@/modules/forms/record";
import type { FormState } from "@/modules/forms/types";
import { mediaConfig } from "@/modules/media/config";
import { getStrings } from "@/modules/site/site-queries";
import { t } from "@/modules/site/strings";
import { checkUploads, confirmStoredUploads, emailLimitKey, storeApplication, uploadsIn } from "./applications";
import { applicationFieldErrors, applicationInput, askedFields, buildApplicationSchema, DEFAULT_FIELDS, defaultFields, snapshotAnswers } from "./form-schema";
import { dbApplyTarget } from "./forms";
import { getJob } from "./queries";
import { deadlinePassed } from "./role-status";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Apply for a published role. Order: honeypot, per-IP limit and Turnstile (guardSubmission),
 * then the form's own Zod schema, the per-email limit, the upload signatures, and storage.
 * The confirmation email goes out after the response.
 */
export async function submitApplication(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const guard = await guardSubmission("apply", fd);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", ref: "OK" };

  const copy = await getStrings();
  const fromDb = contentFromDb();
  const target = fromDb
    ? await dbApplyTarget(getDb(), String(slug))
    : await getJob(String(slug)).then((j) => (j ? { jobId: null, slug: j.slug, title: j.title, formId: null, fields: DEFAULT_FIELDS, validThrough: j.validThrough } : null));
  // Only open roles take applications, and only until the end of their last day (Dhaka).
  if (!target || deadlinePassed(target.validThrough)) return { status: "error", message: t(copy, "apply.err.closed") };

  const cfg = mediaConfig();
  const keys = cfg.uploads ? { cloud: cfg.cloud, apiKey: cfg.apiKey!, apiSecret: cfg.apiSecret!, folder: cfg.folder } : null;
  // Only the questions this applicant was shown (conditions are checked again here); hidden answers are dropped.
  // A role without its own form asks the default questions in the site's wording (as the page showed them).
  const fields = askedFields(target.formId ? target.fields : defaultFields(copy), fd);
  const parsed = buildApplicationSchema(fields, { uploads: Boolean(keys), copy }).safeParse(applicationInput(fields, fd));
  if (!parsed.success) {
    return { status: "error", message: t(copy, "apply.err.fields"), fieldErrors: applicationFieldErrors(parsed.error) };
  }
  const { name, email, answers } = parsed.data;
  const e = env();

  const perEmail = await limit(emailLimitKey(email, e.authSecret), 3, DAY_MS);
  if (!perEmail.ok) return { status: "error", message: t(copy, "apply.err.email_limit") };

  const uploads = checkUploads(fields, answers, keys, e.authSecret);
  if (!uploads.ok) {
    return { status: "error", message: t(copy, "apply.err.upload"), fieldErrors: { [uploads.field]: t(copy, "apply.err.upload_again") } };
  }
  if (keys) {
    const real = await confirmStoredUploads(fields, answers, keys, fetch, copy);
    if (!real.ok) return { status: "error", message: t(copy, "apply.err.file_check"), fieldErrors: { [real.field]: real.message } };
  }

  // Without the database (a preview on seed content) the application is accepted and logged only.
  if (!fromDb || !target.jobId) {
    const { ref } = await recordSubmission("apply", { name, email, ...answers });
    return { status: "success", ref };
  }

  const { ref } = await storeApplication(getDb(), {
    jobId: target.jobId,
    jobTitle: target.title,
    formId: target.formId,
    name,
    email,
    answers: snapshotAnswers(fields, answers),
    files: uploadsIn(fields, answers).map(({ field, upload }) => ({ fieldKey: field.key, upload })),
  });

  after(async () => {
    try {
      await sendEmail({ template: "application-received", to: email, props: { name: name.split(" ")[0] || name, role: target.title, reference: ref }, tags: { ref } });
    } catch {
      console.error(JSON.stringify({ event: "application.email_failed", ref }));
    }
  });
  return { status: "success", ref };
}
