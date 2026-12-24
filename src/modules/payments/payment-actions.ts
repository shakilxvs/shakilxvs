"use server";

import { getDb } from "@/lib/db";
import { clientIp, humanCheckMissed, limit } from "@/modules/forms/guard";
import { verifyBotId } from "@/modules/forms/turnstile";
import { getStrings } from "@/modules/site/site-queries";
import { paymentPageMethods, type PublicMethod } from "./payment-page";
import { getPaymentMethods } from "./queries";

export type RevealResult = { status: "ok"; methods: PublicMethod[] } | { status: "error"; message: string };

/** Per-IP budget for showing the details: 10 per 10 minutes. */
const MAX = 10;
const WINDOW_MS = 10 * 60 * 1000;

/**
 * Account details for the private /payment page. They are never in the page's HTML: only this
 * action returns them, after a rate limit and, on production, a Vercel BotID check (the client
 * attaches its challenge to every same-site POST; see src/instrumentation-client.ts). Elsewhere
 * BotID has no endpoint, so the check is skipped like the forms' bot check.
 */
export async function revealPaymentDetails(): Promise<RevealResult> {
  const t = await getStrings();
  const rl = await limit(`payment-reveal:${await clientIp()}`, MAX, WINDOW_MS);
  if (!rl.ok) return { status: "error", message: t["payment.err.limit"] };
  if (process.env.VERCEL_ENV === "production") {
    // Never blocks a payer: a failed verdict is logged and the details are shown (rate limit above).
    const human = await verifyBotId();
    if (!human.ok) humanCheckMissed("payment-reveal", human.reason);
  }
  const all = await getPaymentMethods(getDb());
  return { status: "ok", ...paymentPageMethods(all, { ref: t["payment.ref_fill"], amount: t["payment.amount_fill"] }) };
}
