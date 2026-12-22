import { z } from "zod";

/**
 * Field specs: one description drives both the admin editor (which input to show) and the
 * Zod schema the server validates with (schemaFromFields). Pure module, safe on both sides.
 */
type FieldBase = { key: string; label: string; hint?: string };

export type Field =
  | (FieldBase & { kind: "text"; max?: number; required?: boolean; placeholder?: string })
  | (FieldBase & { kind: "textarea"; max?: number; rows?: number })
  /** Markdown body (## h2, lists, links…), rendered by the site's markdown renderer. */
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
  | (FieldBase & { kind: "color" })
  | (FieldBase & { kind: "list"; fields: Field[]; max?: number; itemLabel?: string });

export type LinkValue = { label: string; href: string };
export type ImageValue = { path: string; alt: string; width: number; height: number } | null;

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

const image = z
  .object({
    path: z.string().trim().min(1).max(600),
    alt: z.string().trim().max(300).default(""),
    width: z.number().int().positive().max(20000),
    height: z.number().int().positive().max(20000),
  })
  .nullable();

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, { error: "Use a 6-digit hex colour, e.g. #5b4bc8." });

export function schemaForField(f: Field): z.ZodType {
  switch (f.kind) {
    case "text": {
      const s = z.string().trim().max(f.max ?? 300);
      return f.required ? s.min(1, { error: `${f.label} is required.` }) : s;
    }
    case "textarea":
      return z.string().trim().max(f.max ?? 4000);
    case "markdown":
      return z.string().max(f.max ?? 40000);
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
      return hex;
    case "list":
      return z.array(schemaFromFields(f.fields)).max(f.max ?? 50);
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
      return "#000000";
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
  const merged = { ...defaults, ...(props && typeof props === "object" ? (props as object) : {}) };
  const r = schemaFromFields(fields).safeParse(merged);
  if (r.success) return { ok: true, value: r.data as T };
  return { ok: false, errors: r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) };
}
