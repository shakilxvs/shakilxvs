import { z } from "zod";
import { checkbox, json, required, str } from "@/modules/admin/form-data";
import { paymentMethodsSchema } from "./methods";
import { CURRENCIES, parseAmount, parsePercent, parseQuantity, type Currency } from "./money";
import { REJECT_REASONS } from "./status";

/** Zod schemas for the owner-console forms. Only named fields are read (no mass assignment). */

const uuid = z.string().regex(/^[0-9a-f-]{36}$/i, { error: "Invalid id." });
const optionalUuid = z
  .string()
  .default("")
  .refine((s) => s === "" || /^[0-9a-f-]{36}$/i.test(s), { error: "Invalid id." })
  .transform((s) => s || null);
const day = (label: string) => z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, { error: `Add ${label}.` });

export const clientSchema = z.object({
  id: optionalUuid,
  name: required("a name", 120),
  company: str(120).default(""),
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Add a valid billing email." })).pipe(z.string().max(200)),
  phone: str(40).default(""),
  country: str(60).default(""),
  address: str(400).default(""),
  notes: str(2000).default(""),
  inquiryId: optionalUuid,
});

export const idSchema = z.object({ id: uuid });

/** Line items from the items editor: description, quantity ("1.5") and unit price ("1,200.00"). */
const rawItems = json(
  z
    .array(z.object({ description: z.string().trim().max(300), quantity: z.string().trim().max(12), unit: z.string().trim().max(20) }))
    .max(50, { error: "Use at most 50 lines." })
    .nullable()
    .transform((a) => (a ?? []).filter((l) => l.description || l.unit)),
);

export const invoiceSchema = z
  .object({
    id: optionalUuid,
    intent: z.enum(["save", "issue"]).default("save"),
    clientId: uuid.or(z.literal("").transform(() => "")),
    title: str(160).default(""),
    currency: z.enum(CURRENCIES, { error: "Pick USD or BDT." }),
    issueDate: day("the issue date"),
    dueDate: day("a due date"),
    discount: z.string().trim().max(20).default(""),
    taxRate: z.string().trim().max(8).default(""),
    notes: str(2000).default(""),
    emailCheck: checkbox,
    items: rawItems,
  })
  .transform((v, ctx) => {
    const currency = v.currency as Currency;
    if (!v.clientId) ctx.addIssue({ code: "custom", path: ["clientId"], message: "Pick a client." });
    if (v.dueDate < v.issueDate) ctx.addIssue({ code: "custom", path: ["dueDate"], message: "The due date can't be before the issue date." });
    const discountMinor = v.discount === "" ? 0 : parseAmount(v.discount, currency);
    if (discountMinor === null) ctx.addIssue({ code: "custom", path: ["discount"], message: "Use an amount like 100 or 100.50." });
    const taxRateBp = parsePercent(v.taxRate);
    if (taxRateBp === null) ctx.addIssue({ code: "custom", path: ["taxRate"], message: "Use a percentage from 0 to 100." });
    const items = v.items.map((l, i) => {
      const quantity = parseQuantity(l.quantity || "1");
      const unitMinor = parseAmount(l.unit, currency);
      if (!l.description) ctx.addIssue({ code: "custom", path: ["items"], message: `Line ${i + 1} needs a description.` });
      if (quantity === null) ctx.addIssue({ code: "custom", path: ["items"], message: `Line ${i + 1}: use a quantity like 1 or 1.5.` });
      if (unitMinor === null) ctx.addIssue({ code: "custom", path: ["items"], message: `Line ${i + 1}: use a price like 1200 or 1,200.50.` });
      return { description: l.description, quantity: quantity ?? 100, unitMinor: unitMinor ?? 0 };
    });
    if (v.intent === "issue" && items.length === 0) ctx.addIssue({ code: "custom", path: ["items"], message: "Add at least one line before issuing." });
    return { ...v, currency, discountMinor: discountMinor ?? 0, taxRateBp: taxRateBp ?? 0, items };
  });

export const voidSchema = z.object({ id: uuid, reason: required("a reason", 300) });

const amountField = z.string().trim().max(20);

export const verifySchema = z.object({
  submissionId: uuid,
  amount: amountField,
  receivedOn: day("the date it arrived"),
  note: str(500).default(""),
  checkMoney: z.literal("on", { error: "Tick all three checks first." }),
  checkAmount: z.literal("on", { error: "Tick all three checks first." }),
  checkRef: z.literal("on", { error: "Tick all three checks first." }),
});

export const rejectSchema = z.object({
  submissionId: uuid,
  reason: z.enum(REJECT_REASONS, { error: "Pick a reason." }),
  message: required("a message for the client", 1000),
});

export const recordSchema = z.object({
  invoiceId: uuid,
  amount: amountField,
  receivedOn: day("the date it arrived"),
  method: required("the method", 30),
  reference: str(120).default(""),
  note: str(500).default(""),
});

export const methodsFormSchema = z.object({ methods: json(paymentMethodsSchema.nullable()).transform((m) => m ?? []) });
