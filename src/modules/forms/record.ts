import "server-only";

/**
 * Accepts a validated submission.
 *
 * TODO(Phase 5/6): store it (inquiries / applications tables) and send the confirmation and
 * owner-notification emails through Resend. Until then the submission is accepted and only
 * a log line without personal data is written: form name, reference, field names, time.
 */
export async function recordSubmission(form: string, data: Record<string, unknown>): Promise<{ ref: string }> {
  const ref = `${form.slice(0, 2).toUpperCase()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  console.info(
    JSON.stringify({
      event: "form.submission",
      form,
      ref,
      fields: Object.keys(data).sort(),
      stored: false,
      at: new Date().toISOString(),
    }),
  );
  return { ref };
}
