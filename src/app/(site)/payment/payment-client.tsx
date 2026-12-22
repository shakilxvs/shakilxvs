"use client";

import { useState } from "react";
import { revealPaymentDetails, type RevealResult } from "@/modules/payments/payment-actions";
import { MethodTabs } from "../pay/[ref]/pay-client";
import type { PayLabels } from "../pay/[ref]/pay-labels";
import s from "../pay/pay.module.css";

type Labels = { reveal: string; loading: string; sample: string; none: string; error: string };

/**
 * The details load only when a person asks: the button calls a server action guarded by BotID
 * and a rate limit, so crawlers that render the page (but don't click) never receive them.
 */
export function PaymentDetails({ labels, payLabels }: { labels: Labels; payLabels: PayLabels }) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<RevealResult | null>(null);

  if (result?.status === "ok") {
    if (!result.methods.length) return <p style={{ margin: 0 }}>{labels.none}</p>;
    return (
      <div>
        {result.sample ? (
          <p style={{ margin: "0 0 16px" }}>
            <span className={s.sample}>{labels.sample}</span>
          </p>
        ) : null}
        <MethodTabs methods={result.methods} labels={payLabels} />
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        className="btn bp"
        disabled={pending}
        aria-busy={pending}
        onClick={async () => {
          setPending(true);
          try {
            setResult(await revealPaymentDetails());
          } catch {
            setResult({ status: "error", message: labels.error });
          } finally {
            setPending(false);
          }
        }}
      >
        {pending ? labels.loading : labels.reveal}
      </button>
      {result?.status === "error" ? (
        <p role="alert" className={s.error} style={{ marginTop: 16 }}>
          {result.message}
        </p>
      ) : null}
    </div>
  );
}
