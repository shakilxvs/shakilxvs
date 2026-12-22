import { describe, expect, it } from "vitest";
import { DEFAULT_PAYMENT_METHODS, type PaymentMethodConfig } from "@/modules/payments/methods";
import { paymentPageMethods } from "@/modules/payments/payment-page";

const fill = { ref: "your name", amount: "the agreed amount" };

describe("paymentPageMethods (private /payment page)", () => {
  it("keeps enabled methods in order and fills the invoice placeholders with words", () => {
    const { methods } = paymentPageMethods(DEFAULT_PAYMENT_METHODS, fill);
    expect(methods.map((m) => m.key)).toEqual(DEFAULT_PAYMENT_METHODS.filter((m) => m.enabled).map((m) => m.key));
    const bank = methods.find((m) => m.key === "bank")!;
    expect(bank.steps).toContain("Start a transfer in USD or BDT.");
    expect(bank.steps).toContain("Add your name as the reference.");
    expect(methods.flatMap((m) => [...m.steps, m.note]).join(" ")).not.toMatch(/\{(ref|amount|currency)\}/);
  });

  it("adds no invoice reference field and leaves out disabled methods", () => {
    const list: PaymentMethodConfig[] = DEFAULT_PAYMENT_METHODS.map((m, i) => ({ ...m, enabled: i !== 0 }));
    const { methods } = paymentPageMethods(list, fill);
    expect(methods.some((m) => m.key === DEFAULT_PAYMENT_METHODS[0].key)).toBe(false);
    for (const m of methods) expect(m.fields).toEqual(list.find((x) => x.key === m.key)!.fields);
  });

  it("flags sample details while any placeholder remains", () => {
    expect(paymentPageMethods(DEFAULT_PAYMENT_METHODS, fill).sample).toBe(true);
    const real: PaymentMethodConfig[] = [
      { ...DEFAULT_PAYMENT_METHODS[0], fields: [{ label: "Account", value: "123" }], note: "", steps: ["Send it."] },
    ];
    expect(paymentPageMethods(real, fill).sample).toBe(false);
  });
});
