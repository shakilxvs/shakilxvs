import { z } from "zod";
import { t } from "@/modules/site/strings";

type Copy = Partial<Record<string, string>>;

/**
 * The pay page's proof form. Amount and method are checked against the invoice afterwards.
 * Messages come from Admin → Texts when the route passes `strings`; the defaults otherwise.
 */
export function makeProofSchema(strings: Copy = {}) {
  const tooLong = (max: string) => ({ error: t(strings, "form.common.err.too_long", { max }) });
  return z.object({
    method: z.string().trim().min(1, { error: t(strings, "pay.proof.err.method") }).max(30),
    amount: z.string().trim().min(1, { error: t(strings, "pay.proof.err.amount") }).max(20),
    sentOn: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { error: t(strings, "pay.proof.err.sent_on") }),
    transactionId: z.string().trim().min(3, { error: t(strings, "pay.proof.err.tx") }).max(120, tooLong("120")),
    payerName: z.string().trim().max(120, tooLong("120")).default(""),
    note: z.string().trim().max(1000, tooLong("1,000")).default(""),
  });
}

export const proofSchema = makeProofSchema();

export type ProofResponse =
  | { ok: true; status: "proof_received" }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

/** A sent date within reason: not before the invoice was issued (minus a week) and not in the future. */
export function sentOnProblem(sentOn: string, issueDate: string, today: string, strings: Copy = {}): string | null {
  if (sentOn > today) return t(strings, "pay.proof.err.future");
  const earliest = new Date(`${issueDate}T00:00:00Z`);
  earliest.setUTCDate(earliest.getUTCDate() - 7);
  if (sentOn < earliest.toISOString().slice(0, 10)) return t(strings, "pay.proof.err.before_issue");
  return null;
}
