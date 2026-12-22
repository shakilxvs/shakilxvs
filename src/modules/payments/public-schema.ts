import { z } from "zod";

/** The pay page's proof form. Amount and method are checked against the invoice afterwards. */
export const proofSchema = z.object({
  method: z.string().trim().min(1, { error: "Pick how you paid." }).max(30),
  amount: z.string().trim().min(1, { error: "Add the amount you sent." }).max(20),
  sentOn: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Add the date you sent it." }),
  transactionId: z.string().trim().min(3, { error: "Add the transaction ID from your receipt." }).max(120, { error: "Keep it under 120 characters." }),
  payerName: z.string().trim().max(120, { error: "Keep it under 120 characters." }).default(""),
  note: z.string().trim().max(1000, { error: "Keep it under 1,000 characters." }).default(""),
});

export type ProofFields = z.infer<typeof proofSchema>;

export type ProofResponse =
  | { ok: true; status: "proof_received" }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

/** A sent date within reason: not before the invoice was issued (minus a week) and not in the future. */
export function sentOnProblem(sentOn: string, issueDate: string, today: string): string | null {
  if (sentOn > today) return "The date can't be in the future.";
  const earliest = new Date(`${issueDate}T00:00:00Z`);
  earliest.setUTCDate(earliest.getUTCDate() - 7);
  if (sentOn < earliest.toISOString().slice(0, 10)) return "That date is before this invoice was issued.";
  return null;
}
