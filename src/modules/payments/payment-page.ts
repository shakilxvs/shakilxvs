import { fillMethodText, isShown, type PaymentMethodConfig } from "./methods";

/** A method as the payer sees it (the /payment page and the /pay/<ref> invoice page). */
export type PublicMethod = {
  key: string;
  label: string;
  steps: string[];
  fields: { label: string; value: string; group?: string }[];
  note: string;
  warning: string;
  txLabel: string;
  logoUrl?: string;
  qrUrl?: string;
  link?: string;
};

/** What a payer sees of one method: its texts filled in, nothing admin-only. */
export function toPublicMethod(m: PaymentMethodConfig, vars: { ref: string; amount: string; currency: string }): PublicMethod {
  return {
    key: m.key,
    label: m.label,
    steps: m.steps.map((t) => fillMethodText(t, vars)),
    fields: m.fields,
    note: fillMethodText(m.note, vars),
    warning: fillMethodText(m.warning, vars),
    txLabel: m.txLabel,
    ...(m.logoUrl ? { logoUrl: m.logoUrl } : {}),
    ...(m.qrUrl ? { qrUrl: m.qrUrl } : {}),
    ...(m.link ? { link: m.link } : {}),
  };
}

/**
 * The shown methods (enabled, not archived) for the no-invoice page, in configured order. There
 * is no invoice, so {ref} and {amount} are filled with words from Admin → Texts, and {currency}
 * with every currency the method takes.
 */
export function paymentPageMethods(all: readonly PaymentMethodConfig[], fill: { ref: string; amount: string }) {
  const methods = all.filter(isShown).map((m) => toPublicMethod(m, { ref: fill.ref, amount: fill.amount, currency: m.currencies.join(" or ") }));
  return { methods };
}
