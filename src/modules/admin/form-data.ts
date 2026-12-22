import { z } from "zod";
import { slugify } from "@/lib/markdown";
import { RICH_LIMITS, isEmptyDoc, richTextLength, serializeDoc, toDoc } from "@/lib/rich-text";

/**
 * Zod helpers for FormData sent by the admin form kit (src/components/admin/form).
 * Only fields named in a schema are read: no mass assignment.
 */

export const str = (max = 200) => z.string().trim().max(max, { error: `Keep it under ${max} characters.` });
export const required = (label: string, max = 200) =>
  z.string().trim().min(1, { error: `Add ${label}.` }).max(max, { error: `Keep it under ${max} characters.` });

/**
 * A rich-text field (the editor in src/components/admin/form/markdown-field.tsx). Accepts the
 * editor's document JSON or legacy markdown and trusts neither: the value is rebuilt through the
 * whitelist sanitizer and stored as document JSON ("" when empty). `max` counts characters the
 * way the editor's counter does, so the two always agree.
 */
export const richText = (label: string, max = 20_000, opts: { required?: boolean } = {}) =>
  z
    .string()
    .nullish()
    .transform((value, ctx) => {
      const s = value ?? "";
      if (s.length > RICH_LIMITS.maxJson) {
        ctx.addIssue({ code: "custom", message: `Keep ${label} shorter.` });
        return z.NEVER;
      }
      const doc = toDoc(s);
      if (richTextLength(doc) > max) {
        ctx.addIssue({ code: "custom", message: `Keep it under ${max} characters.` });
        return z.NEVER;
      }
      if (opts.required && isEmptyDoc(doc)) {
        ctx.addIssue({ code: "custom", message: `Add ${label}.` });
        return z.NEVER;
      }
      return serializeDoc(doc);
    });

/** A textarea with one item per line -> string[]. */
export const lines = (maxItems = 40, maxLen = 300) =>
  z
    .string()
    .default("")
    .transform((s) =>
      s
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().max(maxLen, { error: `Keep each line under ${maxLen} characters.` })).max(maxItems));

/** Comma-separated tags -> string[]. */
export const tags = (maxItems = 20) =>
  z
    .string()
    .default("")
    .transform((s) =>
      s
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().max(60)).max(maxItems, { error: `Use at most ${maxItems} tags.` }));

/** JSON from a hidden input (pairs, images), validated by `inner`. */
export const json = <T extends z.ZodType>(inner: T) =>
  z
    .string()
    .default("")
    .transform((s, ctx) => {
      if (!s) return null;
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Invalid value." });
        return z.NEVER;
      }
    })
    .pipe(inner);

export const pairs = (maxItems = 20) =>
  json(
    z
      .array(z.object({ title: z.string().trim().max(120), text: z.string().trim().max(400) }))
      .max(maxItems)
      .nullable()
      .transform((a) => (a ?? []).filter((p) => p.title || p.text)),
  );

/** Question + answer rows, sent by PairsField as {title, text} and stored as {q, a}. */
export const faqPairs = (maxItems = 12, maxAnswer = 1000) =>
  json(
    z
      .array(z.object({ title: z.string().trim().max(200), text: z.string().trim().max(maxAnswer, { error: `Keep each answer under ${maxAnswer} characters.` }) }))
      .max(maxItems, { error: `Use at most ${maxItems} questions.` })
      .nullable()
      .transform((a) => (a ?? []).filter((p) => p.title || p.text).map((p) => ({ q: p.title, a: p.text }))),
  ).refine((list) => list.every((f) => f.q && f.a), { error: "Each question needs an answer, and each answer a question." });

const imageObject = z.object({
  path: z.string().trim().min(1).max(500),
  alt: z.string().trim().max(300).default(""),
  width: z.coerce.number().int().min(1).max(20000),
  height: z.coerce.number().int().min(1).max(20000),
});

export const imageRef = json(imageObject.nullable());

/** Several image references in order (a gallery), sent as a JSON array. */
export const imageList = (maxItems = 24) =>
  json(
    z
      .array(imageObject)
      .max(maxItems, { error: `Use at most ${maxItems} images.` })
      .nullable()
      .transform((a) => a ?? []),
  );

/** Comma-separated slugs (related items) -> unique string[], order kept. */
export const slugList = (maxItems = 12) =>
  z
    .string()
    .default("")
    .transform((s) => [...new Set(s.split(",").map((t) => t.trim()).filter(Boolean))])
    .pipe(
      z
        .array(z.string().max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: "Pick from the list." }))
        .max(maxItems, { error: `Pick at most ${maxItems}.` }),
    );

export const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("")])
  .optional()
  .transform((v) => v === "on" || v === "true");

export const int = (min = 0, max = 100000) => z.coerce.number().int().min(min).max(max);

/** yyyy-mm-dd or empty -> string | null. */
export const isoDate = z
  .string()
  .trim()
  .default("")
  .refine((s) => s === "" || /^\d{4}-\d{2}-\d{2}$/.test(s), { error: "Use a date like 2026-12-22." })
  .transform((s) => s || null);

/** Lowercase URL slug. Empty means "make one from the title". */
export const slug = z
  .string()
  .trim()
  .max(80)
  .transform((s) => slugify(s))
  .refine((s) => s === "" || /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s), { error: "Use lowercase letters, numbers and dashes." });

export const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((s) => s === "" || /^https:\/\/\S+$/.test(s), { error: "Use a full https:// link." })
  .transform((s) => s || null);

/** Plain object of the string fields in FormData (repeated keys keep the last value). */
export function formObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
  return out;
}
