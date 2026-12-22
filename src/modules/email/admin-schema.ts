import { z } from "zod";
import { safeHref } from "@/lib/markdown";
import { AUDIENCE_KEYS, RECIPIENT_KINDS } from "./audiences";

/** Zod schemas for the email center forms. Only named fields are read. */

const text = (label: string, max: number) =>
  z.string().trim().min(1, { error: `Add ${label}.` }).max(max, { error: `Keep it under ${max} characters.` });
const optional = (max: number) => z.string().trim().max(max, { error: `Keep it under ${max} characters.` }).default("");

const ctaFields = {
  ctaLabel: optional(60),
  ctaUrl: optional(500).refine((v) => v === "" || (/^https:\/\//i.test(v) && safeHref(v) !== null), {
    error: "Use a full https:// link.",
  }),
};

const ctaPair = <T extends { ctaLabel: string; ctaUrl: string }>(v: T, ctx: z.RefinementCtx) => {
  if (Boolean(v.ctaLabel) !== Boolean(v.ctaUrl)) {
    ctx.addIssue({ code: "custom", path: [v.ctaLabel ? "ctaUrl" : "ctaLabel"], message: "Add both the button text and its link, or neither." });
  }
};

export const composeSchema = z
  .object({
    kind: z.enum(RECIPIENT_KINDS, { error: "Choose who it's for." }),
    recipientId: z.uuid({ error: "Choose a recipient." }),
    subject: text("a subject", 150),
    body: text("a message", 10_000),
    ...ctaFields,
  })
  .superRefine(ctaPair);

export const broadcastSchema = z
  .object({
    id: z.union([z.uuid(), z.literal("")]).default(""),
    subject: text("a subject", 150),
    preview: optional(200),
    bodyMarkdown: text("a message", 20_000),
    ...ctaFields,
    audiences: z.array(z.enum(AUDIENCE_KEYS)).min(1, { error: "Choose at least one audience." }),
  })
  .superRefine(ctaPair);

export const idSchema = z.object({ id: z.uuid() });

export const testSchema = z.object({ template: z.string().min(1).max(60) });

export const suppressSchema = z.object({
  email: z.email({ error: "Add a valid email address." }).max(200),
  note: optional(200),
});
