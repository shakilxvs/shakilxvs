import type { ReactNode } from "react";
import type { Field } from "../fields";

/**
 * A section type: what the editor shows (label, fields) and the seed copy (defaults).
 * The renderer lives in a separate server-only map (render.tsx) so the admin bundle and the
 * public bundle each take only their half.
 */
export type SectionDef<P extends Record<string, unknown> = Record<string, unknown>> = {
  /** Stable id stored in page_sections.type, e.g. "home.hero" or "rich_text". */
  type: string;
  label: string;
  description?: string;
  /** Page slugs this type belongs to. Omitted = a library block any page can use. */
  pages?: readonly string[];
  fields: Field[];
  /** Seed values: today's exact copy for built-in sections. */
  defaults: P;
};

/** A built-in page and its seed content (section types in order, with optional prop overrides). */
export type SystemPageSeed = {
  slug: string;
  /** Public path, e.g. "/" or "/services". */
  path: string;
  title: string;
  seo: { title: string; description: string };
  sections: { type: string; props?: Record<string, unknown>; visible?: boolean }[];
};

/** Passed to every renderer. */
export type SectionCtx = {
  pageSlug: string;
  index: number;
  /** "pr-h" for the first section of its type on the page, "pr-h-3" for later copies. */
  id: (base: string) => string;
  draft: boolean;
};

export type SectionComponent<P = Record<string, unknown>> = (p: { props: P; ctx: SectionCtx }) => ReactNode | Promise<ReactNode>;

/** Identity helper that keeps the props type of a def. */
export function defineSection<P extends Record<string, unknown>>(def: SectionDef<P>): SectionDef<P> {
  return def;
}
