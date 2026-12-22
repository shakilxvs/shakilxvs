import { z } from "zod";
import { RICH_LIMITS, isRichDoc, richTextLength, serializeDoc, toDoc } from "@/lib/rich-text";

/**
 * Field specs: one description drives both the admin editor (which input to show) and the
 * Zod schema the server validates with (schemaFromFields). Pure module, safe on both sides.
 */
type FieldBase = { key: string; label: string; hint?: string };

export type Field =
  | (FieldBase & { kind: "text"; max?: number; required?: boolean; placeholder?: string })
  | (FieldBase & { kind: "textarea"; max?: number; rows?: number })
  /** Rich text (the admin's editor; document JSON, or markdown in older content), rendered by Markdown. */
  | (FieldBase & { kind: "markdown"; max?: number })
  /** One string per line, e.g. headline lines. */
  | (FieldBase & { kind: "lines"; max?: number })
  /** Internal path, https link, mailto: or tel:. Empty allowed unless required. */
  | (FieldBase & { kind: "url"; required?: boolean })
  /** Button/link: { label, href }. An empty label hides it. */
  | (FieldBase & { kind: "link" })
  | (FieldBase & { kind: "image" })
  | (FieldBase & { kind: "select"; options: readonly { value: string; label: string }[] })
  | (FieldBase & { kind: "bool" })
  | (FieldBase & { kind: "number"; min?: number; max?: number })
  /** `optional`: may be left empty ("" = not set). */
  | (FieldBase & { kind: "color"; optional?: boolean })
  | (FieldBase & { kind: "list"; fields: Field[]; max?: number; itemLabel?: string })
  /** A team member, by handle ("" = none). The editor lists the people on the Team page. */
  | (FieldBase & { kind: "person" });

export type LinkValue = { label: string; href: string };
/** A rectangle or point on an image, as fractions (0–1) of its width and height. */
export type CropRect = { x: number; y: number; w: number; h: number };
export type FocusPoint = { x: number; y: number };
/**
 * A picked image. `crop` (zoomed-in part to keep) and `focus` (the point that must stay in
 * frame when a layout crops it) are optional: an image saved before they existed renders as before.
 */
export type ImageValue = { path: string; alt: string; width: number; height: number; crop?: CropRect; focus?: FocusPoint } | null;

/** Links the site may render: site paths, https/http, mailto:, tel:, in-page anchors. Never javascript: or data:. */
export function isSafeHref(href: string): boolean {
  const h = href.trim();
  if (!h) return false;
  if (/^\/(?!\/)/.test(h)) return true;
  if (/^#[\w-]*$/.test(h)) return true;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(h)) return true;
  if (/^mailto:[^\s"'<>]+$/i.test(h)) return true;
  if (/^tel:\+?[\d\s().-]+$/i.test(h)) return true;
  return false;
}

const href = z
  .string()
  .trim()
  .max(600)
  .refine((v) => v === "" || isSafeHref(v), { error: "Use a site path (/about), a full https:// link, mailto: or tel:." });

const unit = z.number().min(0).max(1);

const image = z
  .object({
    path: z.string().trim().min(1).max(600),
    alt: z.string().trim().max(300).default(""),
    width: z.number().int().positive().max(20000),
    height: z.number().int().positive().max(20000),
    crop: z
      .object({ x: unit, y: unit, w: z.number().min(0.05).max(1), h: z.number().min(0.05).max(1) })
      .refine((c) => c.x + c.w <= 1.0001 && c.y + c.h <= 1.0001, { error: "The crop must stay inside the image." })
      .optional(),
    focus: z.object({ x: unit, y: unit }).optional(),
  })
  .nullable();

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, { error: "Use a 6-digit hex colour, e.g. #4f3fd8." });

/**
 * A rich-text field: the editor's document JSON or (older content and defaults) markdown.
 * Documents are rebuilt through the whitelist sanitizer, so stored or posted JSON can only hold
 * safe links, this site's images and theme colours; `max` counts characters the way the editor
 * does. Markdown passes through as before, to the same renderer.
 */
function richField(label: string, max: number) {
  return z.string().transform((value, ctx) => {
    if (!isRichDoc(value)) {
      if (value.length > max) ctx.addIssue({ code: "custom", message: `Keep ${label.toLowerCase()} under ${max} characters.` });
      return value;
    }
    if (value.length > RICH_LIMITS.maxJson) {
      ctx.addIssue({ code: "custom", message: `Keep ${label.toLowerCase()} shorter.` });
      return z.NEVER;
    }
    const doc = toDoc(value);
    if (richTextLength(doc) > max) ctx.addIssue({ code: "custom", message: `Keep ${label.toLowerCase()} under ${max} characters.` });
    return serializeDoc(doc);
  });
}

export function schemaForField(f: Field): z.ZodType {
  switch (f.kind) {
    case "text": {
      const s = z.string().trim().max(f.max ?? 300);
      return f.required ? s.min(1, { error: `${f.label} is required.` }) : s;
    }
    case "textarea":
      return z.string().trim().max(f.max ?? 4000);
    case "markdown":
      return richField(f.label, f.max ?? 40000);
    case "lines":
      return z.array(z.string().trim().max(200)).max(f.max ?? 12);
    case "url":
      return f.required ? href.refine((v) => v !== "", { error: `${f.label} needs a link.` }) : href;
    case "link":
      return z.object({ label: z.string().trim().max(120), href });
    case "image":
      return image;
    case "select":
      return z.enum(f.options.map((o) => o.value) as [string, ...string[]]);
    case "bool":
      return z.boolean();
    case "number":
      return z.number().min(f.min ?? -1e9).max(f.max ?? 1e9);
    case "color":
      return f.optional ? hex.or(z.literal("")) : hex;
    case "person":
      return z
        .string()
        .trim()
        .max(40)
        .regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, { error: "Pick a team member." });
    case "list":
      // An item saved before a field was added gets that field's empty value, so adding a
      // field to a list never makes old items invalid.
      return z
        .array(z.preprocess((v) => (v && typeof v === "object" && !Array.isArray(v) ? { ...emptyValues(f.fields), ...v } : v), schemaFromFields(f.fields)))
        .max(f.max ?? 50);
  }
}

/** Strict object schema for a set of fields (unknown keys are dropped). */
export function schemaFromFields(fields: readonly Field[]) {
  const shape: Record<string, z.ZodType> = {};
  for (const f of fields) shape[f.key] = schemaForField(f);
  return z.object(shape);
}

/** An empty value for a field (used when adding a list item or a new section). */
export function emptyValue(f: Field): unknown {
  switch (f.kind) {
    case "lines":
    case "list":
      return [];
    case "link":
      return { label: "", href: "" };
    case "image":
      return null;
    case "select":
      return f.options[0]?.value ?? "";
    case "bool":
      return false;
    case "number":
      return f.min ?? 0;
    case "color":
      return f.optional ? "" : "#000000";
    default:
      return "";
  }
}

export function emptyValues(fields: readonly Field[]): Record<string, unknown> {
  return Object.fromEntries(fields.map((f) => [f.key, emptyValue(f)]));
}

/**
 * Validates `props` for these fields. Missing keys are filled from `defaults` first, so a
 * section saved before a field existed still renders.
 */
export function parseProps<T = Record<string, unknown>>(
  fields: readonly Field[],
  defaults: Record<string, unknown>,
  props: unknown,
): { ok: true; value: T } | { ok: false; errors: { path: string; message: string }[] } {
  const merged: Record<string, unknown> = { ...defaults, ...(props && typeof props === "object" ? (props as object) : {}) };
  const r = schemaFromFields(fields).safeParse(merged);
  const style = merged[STYLE_KEY] === undefined ? undefined : styleSchema.safeParse(merged[STYLE_KEY]);
  const errors = [
    ...(r.success ? [] : r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))),
    ...(style && !style.success ? style.error.issues.map((i) => ({ path: [STYLE_KEY, ...i.path].join("."), message: i.message })) : []),
  ];
  if (!r.success || errors.length) return { ok: false, errors };
  const value: Record<string, unknown> = r.data;
  // The section's look (any section type): kept only when something is set, so an untouched
  // section's props are exactly what they were before section styles existed.
  if (style?.success && !isEmptyStyle(style.data)) value[STYLE_KEY] = style.data;
  return { ok: true, value: value as T };
}

// ---------------------------------------------------------------- section style (every section)

/** Where a section keeps its look. Not a field of its type: every section type has it. */
export const STYLE_KEY = "_style";

export const SECTION_BACKGROUNDS = [
  { value: "", label: "As designed" },
  { value: "plain", label: "Page colour" },
  { value: "soft", label: "Soft tint" },
  { value: "dark", label: "Dark" },
  { value: "accent", label: "Accent colour" },
  { value: "custom", label: "Custom colour" },
] as const;

/** The look of one section: background, text colour, spacing and on which screens it shows. */
export const STYLE_FIELDS: Field[] = [
  { key: "bg", label: "Background", kind: "select", options: SECTION_BACKGROUNDS },
  { key: "bgColor", label: "Custom background colour", kind: "color", optional: true, hint: "Used when the background is “Custom colour”." },
  { key: "ink", label: "Text colour", kind: "color", optional: true, hint: "Empty keeps the designed text colour." },
  {
    key: "space",
    label: "Space above and below",
    kind: "select",
    options: [
      { value: "", label: "As designed" },
      { value: "none", label: "None" },
      { value: "tight", label: "Tight" },
      { value: "roomy", label: "Roomy" },
    ],
  },
  {
    key: "show",
    label: "Show on",
    kind: "select",
    options: [
      { value: "", label: "Every screen" },
      { value: "desktop", label: "Desktop and tablet only" },
      { value: "phone", label: "Phones only" },
    ],
  },
  { key: "anchor", label: "Link name", kind: "text", max: 40, hint: "Lets a button jump here, e.g. “pricing” for a /page#pricing link. Letters, numbers and dashes." },
];

export type SectionStyle = { bg: string; bgColor: string; ink: string; space: string; show: string; anchor: string };

export const EMPTY_STYLE: SectionStyle = { bg: "", bgColor: "", ink: "", space: "", show: "", anchor: "" };

const styleSchema = z.object({
  bg: z.enum(SECTION_BACKGROUNDS.map((b) => b.value) as [string, ...string[]]).default(""),
  bgColor: hex.or(z.literal("")).default(""),
  ink: hex.or(z.literal("")).default(""),
  space: z.enum(["", "none", "tight", "roomy"]).default(""),
  show: z.enum(["", "desktop", "phone"]).default(""),
  anchor: z
    .string()
    .trim()
    .max(40)
    .regex(/^[a-z0-9-]*$/i, { error: "Use letters, numbers and dashes only." })
    .default(""),
});

/** True when nothing in the style differs from the section's own design. */
export function isEmptyStyle(s: Partial<SectionStyle> | undefined | null): boolean {
  if (!s) return true;
  const v = { ...EMPTY_STYLE, ...s };
  return !v.bg && !v.space && !v.show && !v.anchor && !v.ink;
}

/** A section's style, or null when it has none (props already validated by parseProps). */
export function sectionStyle(props: Record<string, unknown>): SectionStyle | null {
  const r = styleSchema.safeParse(props[STYLE_KEY]);
  return r.success && !isEmptyStyle(r.data) ? r.data : null;
}
