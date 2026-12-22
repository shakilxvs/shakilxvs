import { fillMethodText, hasPlaceholders, type PaymentMethodConfig } from "./methods";

/** A method as the private /payment page shows it: same shape as the pay page's ShownMethod. */
export type PublicMethod = {
  key: string;
  label: string;
  steps: string[];
  fields: { label: string; value: string }[];
  note: string;
  warning: string;
  txLabel: string;
};

/**
 * The enabled methods for the no-invoice page, in configured order. There is no invoice, so
 * {ref} and {amount} are filled with words from Admin → Texts, and {currency} with every
 * currency the method takes.
 */
export function paymentPageMethods(all: readonly PaymentMethodConfig[], fill: { ref: string; amount: string }) {
  const enabled = all.filter((m) => m.enabled);
  const methods: PublicMethod[] = enabled.map((m) => {
    const vars = { ref: fill.ref, amount: fill.amount, currency: m.currencies.join(" or ") };
    return {
      key: m.key,
      label: m.label,
      steps: m.steps.map((t) => fillMethodText(t, vars)),
      fields: m.fields,
      note: fillMethodText(m.note, vars),
      warning: m.warning,
      txLabel: m.txLabel,
    };
  });
  return { methods, sample: enabled.some(hasPlaceholders) };
}
