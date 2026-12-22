import { z } from "zod";
import { cleanHref, isLibraryImage, parseRichBody, type Block } from "./rich";
import { MAX_ATTACHMENT_BYTES, MAX_RECIPIENTS, MAX_SCHEDULE_DAYS } from "./send";
import type { EmailAttachment } from "./schema";

/** Zod schemas and form readers for the composer, signatures and invoice emails. Pure. */

const DAY_MS = 24 * 60 * 60 * 1000;
const emailAddress = z.email();

/** "Ana <ana@x.com>, b@y.com; c@z.com" or a JSON array → bare addresses. Bad ones are returned too. */
export function splitAddresses(raw: string): { valid: string[]; invalid: string[] } {
  let parts: string[];
  const t = raw.trim();
  if (t.startsWith("[")) {
    try {
      const arr = JSON.parse(t) as unknown;
      parts = Array.isArray(arr) ? arr.map(String) : [];
    } catch {
      parts = [];
    }
  } else parts = t.split(/[,;\n]+/);
  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    const addr = (p.match(/<([^>]+)>/)?.[1] ?? p).trim();
    if (!addr) continue;
    if (!emailAddress.safeParse(addr).success || addr.length > 254) {
      invalid.push(addr);
      continue;
    }
    const key = addr.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(addr);
  }
  return { valid, invalid };
}

const addressList = (field: string) =>
  z
    .string()
    .max(20_000)
    .default("")
    .transform((raw, ctx) => {
      const { valid, invalid } = splitAddresses(raw);
      if (invalid.length) {
        ctx.addIssue({ code: "custom", message: `Check ${invalid.length === 1 ? "this address" : "these addresses"}: ${invalid.slice(0, 3).join(", ")}` });
        return z.NEVER;
      }
      if (valid.length > MAX_RECIPIENTS) {
        ctx.addIssue({ code: "custom", message: `Use at most ${MAX_RECIPIENTS} addresses in ${field}.` });
        return z.NEVER;
      }
      return valid;
    });

const attachments = z
  .string()
  .default("")
  .transform((s, ctx): EmailAttachment[] => {
    if (!s) return [];
    try {
      return JSON.parse(s) as EmailAttachment[];
    } catch {
      ctx.addIssue({ code: "custom", message: "The attachments couldn't be read." });
      return z.NEVER;
    }
  })
  .pipe(
    z
      .array(
        z.strictObject({
          filename: z.string().trim().min(1).max(200),
          url: z.string().max(2_000).refine((u) => /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/(image|raw|video)\/upload\//i.test(u), { error: "Attach files from the media library." }),
          bytes: z.number().int().min(0),
        }),
      )
      .max(10, { error: "Attach at most 10 files." })
      .refine((a) => a.reduce((n, f) => n + f.bytes, 0) <= MAX_ATTACHMENT_BYTES, { error: "Attachments are over 25 MB together." }),
  );

const body = z
  .string()
  .default("[]")
  .transform((s, ctx): Block[] => {
    const r = parseRichBody(s);
    if (!r.ok) {
      ctx.addIssue({ code: "custom", message: r.message });
      return z.NEVER;
    }
    return r.blocks;
  });

export const COMPOSE_INTENTS = ["send", "schedule", "save", "test"] as const;
export type ComposeIntent = (typeof COMPOSE_INTENTS)[number];

export const composeFormSchema = z
  .object({
    id: z.union([z.uuid(), z.literal("")]).default(""),
    intent: z.enum(COMPOSE_INTENTS).default("save"),
    to: addressList("To"),
    cc: addressList("Cc"),
    bcc: addressList("Bcc"),
    subject: z.string().trim().max(200, { error: "Keep the subject under 200 characters." }).default(""),
    preheader: z.string().trim().max(200, { error: "Keep the preview line under 200 characters." }).default(""),
    body,
    signatureId: z.union([z.uuid(), z.literal("")]).default(""),
    attachments,
    /** ISO time from the browser (it converts the local date and time). */
    scheduledFor: z.string().trim().max(40).default(""),
  })
  .superRefine((v, ctx) => {
    if (v.intent === "save") return;
    if (!v.subject) ctx.addIssue({ code: "custom", path: ["subject"], message: "Add a subject." });
    if (!v.body.length) ctx.addIssue({ code: "custom", path: ["body"], message: "Write a message." });
    if (v.intent === "test") return;
    if (!v.to.length) ctx.addIssue({ code: "custom", path: ["to"], message: "Add at least one address." });
    if (v.to.length + v.cc.length + v.bcc.length > MAX_RECIPIENTS) ctx.addIssue({ code: "custom", path: ["to"], message: `Use at most ${MAX_RECIPIENTS} addresses in total.` });
    if (v.intent === "schedule") {
      if (v.attachments.length) ctx.addIssue({ code: "custom", path: ["scheduledFor"], message: "Emails with attachments can't be scheduled. Remove them or send now." });
      const at = Date.parse(v.scheduledFor);
      if (!Number.isFinite(at)) ctx.addIssue({ code: "custom", path: ["scheduledFor"], message: "Pick a date and time." });
      else if (at < Date.now() + 2 * 60_000) ctx.addIssue({ code: "custom", path: ["scheduledFor"], message: "Pick a time at least a few minutes from now." });
      else if (at > Date.now() + MAX_SCHEDULE_DAYS * DAY_MS) ctx.addIssue({ code: "custom", path: ["scheduledFor"], message: `Pick a time within ${MAX_SCHEDULE_DAYS} days.` });
    }
  });

export type ComposeForm = z.infer<typeof composeFormSchema>;

export const templateFormSchema = z.object({
  id: z.union([z.uuid(), z.literal("")]).default(""),
  name: z.string().trim().min(1, { error: "Name the template." }).max(80, { error: "Keep the name under 80 characters." }),
  subject: z.string().trim().max(200).default(""),
  preheader: z.string().trim().max(200).default(""),
  body: body.refine((b) => b.length > 0, { error: "Write the template's message." }),
  signatureId: z.union([z.uuid(), z.literal("")]).default(""),
});

// ---------------------------------------------------------------- signatures

const linkRows = (max: number) =>
  z
    .string()
    .default("[]")
    .transform((s, ctx) => {
      try {
        return JSON.parse(s || "[]") as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Invalid value." });
        return z.NEVER;
      }
    })
    .pipe(z.array(z.object({ label: z.string().trim().max(40), href: z.string().trim().max(500) })).max(max, { error: `Use at most ${max}.` }))
    .transform((rows, ctx) => {
      const out: { label: string; href: string }[] = [];
      for (const r of rows) {
        if (!r.label && !r.href) continue;
        const href = cleanHref(r.href);
        if (!r.label || !href) {
          ctx.addIssue({ code: "custom", message: `Give "${r.label || r.href}" a label and a full link.` });
          return z.NEVER;
        }
        out.push({ label: r.label, href });
      }
      return out;
    });

const optional = (max: number) => z.string().trim().max(max, { error: `Keep it under ${max} characters.` }).default("");

export const signatureFormSchema = z.object({
  id: z.union([z.uuid(), z.literal("")]).default(""),
  label: z.string().trim().min(1, { error: "Name this signature, e.g. Founder or Billing." }).max(60),
  fullName: z.string().trim().min(1, { error: "Add the name to sign with." }).max(80),
  title: optional(80),
  company: optional(80),
  imageUrl: optional(1000).refine((v) => !v || isLibraryImage(v), { error: "Choose the picture from the media library." }),
  imageShape: z.enum(["round", "square"]).default("round"),
  phone: optional(40).refine((v) => !v || /^[0-9+().\s/-]{5,}$/.test(v), { error: "Use digits, spaces and + ( ) - only." }),
  email: z.union([z.email({ error: "Add a valid email address." }).max(200), z.literal("")]).default(""),
  website: optional(300).transform((v, ctx) => {
    if (!v) return "";
    const h = cleanHref(v);
    if (!h || !/^https?:/.test(h)) {
      ctx.addIssue({ code: "custom", message: "Use a full web address." });
      return z.NEVER;
    }
    return h;
  }),
  links: linkRows(4),
  socials: linkRows(8),
  isDefault: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(false),
});
export type SignatureForm = z.infer<typeof signatureFormSchema>;

// ---------------------------------------------------------------- invoices

export const invoiceEmailSchema = z
  .object({
    id: z.uuid(),
    to: addressList("To"),
    cc: addressList("Cc"),
    mode: z.enum(["invoice", "link"]).default("invoice"),
    message: z.string().trim().max(2_000, { error: "Keep the note under 2,000 characters." }).default(""),
  })
  .superRefine((v, ctx) => {
    if (!v.to.length) ctx.addIssue({ code: "custom", path: ["to"], message: "Add at least one address." });
  });
