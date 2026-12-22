import { z } from "zod";
import { parseProps } from "./fields";
import { sectionDef } from "./sections/registry";

/**
 * Validation for page-builder writes (pure; shared by the server actions and tests).
 * - A draft is checked for shape (known section types, uuids, size) so autosave never loses
 *   work mid-edit. Each section's fields are checked too and the problems are reported.
 * - Publishing requires every section to pass its field schema.
 * Public pages re-validate every section at render time as well.
 */

export const MAX_SECTIONS = 60;
export const MAX_DRAFT_BYTES = 400_000;

export const seoSchema = z.object({
  title: z.string().trim().max(70, { error: "Keep the SEO title under 70 characters." }).default(""),
  description: z.string().trim().max(200, { error: "Keep the description under 200 characters." }).default(""),
  image: z
    .object({
      path: z.string().trim().min(1).max(600),
      alt: z.string().trim().max(300).default(""),
      width: z.number().int().positive().max(20000),
      height: z.number().int().positive().max(20000),
    })
    .nullable()
    .default(null),
  noindex: z.boolean().default(false),
});

const sectionSchema = z.object({
  id: z.uuid(),
  type: z.string().refine((t) => Boolean(sectionDef(t)), { error: "Unknown section type." }),
  props: z.record(z.string(), z.unknown()),
  visible: z.boolean(),
});

export const draftSchema = z
  .object({
    title: z.string().trim().min(1, { error: "Give the page a title." }).max(160),
    seo: seoSchema,
    sections: z.array(sectionSchema).max(MAX_SECTIONS, { error: `A page can hold up to ${MAX_SECTIONS} sections.` }),
  })
  .refine((d) => JSON.stringify(d).length <= MAX_DRAFT_BYTES, { error: "This page is too large to save." })
  .refine((d) => new Set(d.sections.map((s) => s.id)).size === d.sections.length, { error: "Duplicate section ids." });

export type DraftInput = z.infer<typeof draftSchema>;
export type SectionProblem = { id: string; type: string; errors: { path: string; message: string }[] };

/** Field problems per section (empty when every section is valid). */
export function sectionProblems(sections: DraftInput["sections"]): SectionProblem[] {
  const out: SectionProblem[] = [];
  for (const s of sections) {
    const def = sectionDef(s.type);
    if (!def) continue;
    const r = parseProps(def.fields, def.defaults, s.props);
    if (!r.ok) out.push({ id: s.id, type: s.type, errors: r.errors });
  }
  return out;
}

/** The draft with every section's props normalised by its schema (for publishing). */
export function normaliseSections(sections: DraftInput["sections"]): DraftInput["sections"] | null {
  const out: DraftInput["sections"] = [];
  for (const s of sections) {
    const def = sectionDef(s.type);
    if (!def) return null;
    const r = parseProps(def.fields, def.defaults, s.props);
    if (!r.ok) return null;
    out.push({ ...s, props: r.value });
  }
  return out;
}

export const newPageSchema = z.object({
  title: z.string().trim().min(1, { error: "Give the page a title." }).max(160),
  slug: z.string().trim().toLowerCase(),
});
