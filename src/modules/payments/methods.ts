import { z } from "zod";
import type { PaymentMethodConfig } from "@/lib/db/schema/content";
import { CURRENCIES, type Currency } from "./money";

export type { PaymentMethodConfig } from "@/lib/db/schema/content";

/**
 * Default payment methods, used until the owner saves their own in /admin/payments/methods.
 * Every value in [brackets] is a placeholder for the owner to fill in (no real account details
 * live in code). Admin → Payments flags methods that still hold them; the public pages never do.
 */
export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    key: "bank",
    label: "Bank transfer",
    currencies: ["USD", "BDT"],
    enabled: true,
    steps: ["Start a transfer in {currency}.", "Copy the payment details.", "Add {ref} as the reference.", "Keep the confirmation."],
    fields: [
      { label: "Account name", value: "[Account name]" },
      { label: "Bank", value: "[Bank name]" },
      { label: "Account number or IBAN", value: "[Account number]" },
      { label: "SWIFT or BIC", value: "[SWIFT code]" },
    ],
    note: "International transfers can take a few business days. Bank charges: [fee policy].",
    txLabel: "Bank reference",
    warning: "",
  },
  {
    key: "wise",
    label: "Wise",
    currencies: ["USD"],
    enabled: true,
    steps: ["In Wise, send {currency} to the payment details.", "Choose a business recipient if asked.", "Add {ref} as the reference.", "Keep the Wise receipt."],
    fields: [
      { label: "Account holder", value: "[Account holder]" },
      { label: "Account number", value: "[Account number]" },
      { label: "Routing number", value: "[Routing number]" },
    ],
    note: "Wise shows the fee and arrival time before you confirm.",
    txLabel: "Wise transfer ID",
    warning: "",
  },
  {
    key: "payoneer",
    label: "Payoneer",
    currencies: ["USD"],
    enabled: true,
    steps: ["Open the Payoneer request we email you.", "Check it shows {ref} and {amount}.", "Pay by card or bank inside Payoneer.", "Keep the confirmation."],
    fields: [{ label: "Payee", value: "[Payoneer account name]" }],
    note: "Only follow Payoneer links that match this reference and amount.",
    txLabel: "Payoneer transaction ID",
    warning: "",
  },
  {
    key: "bkash",
    label: "bKash",
    currencies: ["BDT"],
    enabled: true,
    steps: ["Open bKash and choose Payment.", "Enter the merchant number and {amount}.", "Type {ref} as the reference.", "Confirm with your PIN, on your own phone only."],
    fields: [
      { label: "bKash merchant number", value: "[Merchant number]" },
      { label: "Merchant name", value: "[Merchant name]" },
    ],
    note: "",
    txLabel: "bKash transaction ID",
    warning: "",
  },
  {
    key: "nagad",
    label: "Nagad",
    currencies: ["BDT"],
    enabled: true,
    steps: ["Open Nagad and choose Merchant Pay.", "Enter the merchant number and {amount}.", "Type {ref} as the reference.", "Confirm with your PIN, on your own phone only."],
    fields: [
      { label: "Nagad merchant number", value: "[Merchant number]" },
      { label: "Merchant name", value: "[Merchant name]" },
    ],
    note: "",
    txLabel: "Nagad transaction ID",
    warning: "",
  },
];

/** True while a value is still a [placeholder]. */
export const isPlaceholderValue = (v: string) => /\[[^\]]+\]/.test(v);

export function hasPlaceholders(m: PaymentMethodConfig): boolean {
  return [...m.fields.map((f) => f.value), m.note, ...m.steps].some(isPlaceholderValue);
}

/** Shown to payers: enabled and not archived. */
export const isShown = (m: PaymentMethodConfig) => m.enabled && !m.archived;

/** Shown methods that take this currency, in configured order. */
export function methodsFor(all: readonly PaymentMethodConfig[], currency: Currency): PaymentMethodConfig[] {
  return all.filter((m) => isShown(m) && m.currencies.includes(currency));
}

/** Most methods the list holds (archived ones included). */
export const MAX_METHODS = 30;

/** Where a logo or QR image may live: the Cloudinary CDN or the built-in /pay-icons (both allowed by the CSP). */
export const isAllowedImage = (u: string) => /^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/[^\s"'<>]+$/.test(u) || /^\/pay-icons\/[a-z0-9-]+\.svg$/.test(u);

/** Fills {ref}, {amount} and {currency} in a method's text. */
export function fillMethodText(text: string, vars: { ref: string; amount: string; currency: string }): string {
  return text.replace(/\{(ref|amount|currency)\}/g, (_, k: "ref" | "amount" | "currency") => vars[k]);
}

const line = (max: number) => z.string().trim().max(max, { error: `Keep it under ${max} characters.` });

export const paymentMethodSchema = z
  .object({
    key: z
      .string()
      .trim()
      .regex(/^[a-z0-9][a-z0-9-]{0,29}$/, { error: "Keys use lowercase letters, numbers and dashes." }),
    label: line(40).min(1, { error: "Each method needs a name." }),
    currencies: z.array(z.enum(CURRENCIES)).min(1, { error: "Pick at least one currency." }),
    enabled: z.boolean(),
    steps: z.array(line(200)).max(8).transform((a) => a.filter(Boolean)),
    fields: z
      .array(z.object({ label: line(60), value: line(200), group: line(40).optional() }))
      .max(40)
      .transform((a) => a.filter((f) => f.label || f.value).map((f) => (f.group ? f : { label: f.label, value: f.value }))),
    note: line(300),
    txLabel: line(60).transform((s) => s || "Transaction ID"),
    warning: line(200),
    logoUrl: line(500).optional().refine((u) => !u || isAllowedImage(u), { error: "Pick the logo from the media library or the built-in icons." }),
    qrUrl: line(500).optional().refine((u) => !u || isAllowedImage(u), { error: "Pick the QR code from the media library." }),
    link: line(500).optional().refine((u) => !u || /^https:\/\/[^\s"'<>]+$/.test(u), { error: "Pay links start with https://." }),
    archived: z.boolean().optional(),
  })
  /** Empty optional keys are not stored. */
  .transform(({ logoUrl, qrUrl, link, archived, ...m }): PaymentMethodConfig => ({
    ...m,
    ...(logoUrl ? { logoUrl } : {}),
    ...(qrUrl ? { qrUrl } : {}),
    ...(link ? { link } : {}),
    ...(archived ? { archived: true } : {}),
  }));

export const paymentMethodsSchema = z
  .array(paymentMethodSchema)
  .max(MAX_METHODS, { error: `Use at most ${MAX_METHODS} methods.` })
  .superRefine((list, ctx) => {
    const seen = new Set<string>();
    for (const m of list) {
      if (seen.has(m.key)) ctx.addIssue({ code: "custom", message: `The key “${m.key}” is used twice.` });
      seen.add(m.key);
    }
  });

/** Details as text: "Label: value" per line; a "# Heading" line starts a group ("Bank info"). */
export function fieldsToText(fields: PaymentMethodConfig["fields"]): string {
  const out: string[] = [];
  for (const f of fields) {
    if (f.group) out.push(`# ${f.group}`);
    out.push(`${f.label}: ${f.value}`);
  }
  return out.join("\n");
}

export function textToFields(text: string): PaymentMethodConfig["fields"] {
  const out: PaymentMethodConfig["fields"] = [];
  let group = "";
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    if (l.startsWith("#")) {
      group = l.replace(/^#+/, "").trim();
      continue;
    }
    const i = l.indexOf(":");
    const f = i < 0 ? { label: l, value: "" } : { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() };
    out.push(group ? { ...f, group } : f);
    group = "";
  }
  return out;
}
