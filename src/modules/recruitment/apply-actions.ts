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
import { checkUploads, confirmStoredUploads, emailLimitKey, storeApplication, uploadsIn } from "./applications";
import { applicationFieldErrors, applicationInput, buildApplicationSchema, DEFAULT_FIELDS, snapshotAnswers } from "./form-schema";
import { dbApplyTarget } from "./forms";
import { getJob } from "./queries";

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

  const fromDb = contentFromDb();
  const target = fromDb
    ? await dbApplyTarget(getDb(), String(slug))
    : await getJob(String(slug)).then((j) => (j ? { jobId: null, slug: j.slug, title: j.title, formId: null, fields: DEFAULT_FIELDS } : null));
  if (!target) return { status: "error", message: "This role is no longer taking applications." };

  const cfg = mediaConfig();
  const keys = cfg.uploads ? { cloud: cfg.cloud, apiKey: cfg.apiKey!, apiSecret: cfg.apiSecret!, folder: cfg.folder } : null;
  const parsed = buildApplicationSchema(target.fields, { uploads: Boolean(keys) }).safeParse(applicationInput(target.fields, fd));
  if (!parsed.success) {
    return { status: "error", message: "Some answers need a look.", fieldErrors: applicationFieldErrors(parsed.error) };
  }
  const { name, email, answers } = parsed.data;
  const e = env();

  const perEmail = await limit(emailLimitKey(email, e.authSecret), 3, DAY_MS);
  if (!perEmail.ok) return { status: "error", message: "We already have applications from this email today. Reply to our email to add anything." };

  const uploads = checkUploads(target.fields, answers, keys, e.authSecret);
  if (!uploads.ok) {
    return { status: "error", message: "A file didn't upload properly.", fieldErrors: { [uploads.field]: "Upload the file again." } };
  }
  if (keys) {
    const real = await confirmStoredUploads(target.fields, answers, keys);
    if (!real.ok) return { status: "error", message: "A file needs a look.", fieldErrors: { [real.field]: real.message } };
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
    answers: snapshotAnswers(target.fields, answers),
    files: uploadsIn(target.fields, answers).map(({ field, upload }) => ({ fieldKey: field.key, upload })),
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
