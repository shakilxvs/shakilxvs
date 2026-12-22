import type { Field } from "@/modules/site/fields";
import { TECH_OPTIONS } from "./registry";

/** A CMS field that picks technologies from the logo set, in order. Stored as [{ tech: key }]. */
export function stackField(key: string, label: string, opts: { max?: number; hint?: string } = {}): Field {
  return {
    key,
    label,
    kind: "list",
    max: opts.max ?? 8,
    itemLabel: "Technology",
    hint: opts.hint ?? "Each one shows its logo (or its name, for brands without a public logo).",
    fields: [{ key: "tech", label: "Technology", kind: "select", options: TECH_OPTIONS }],
  };
}

export type StackValue = { tech: string }[];

/** The stored keys of a stack field, in order. */
export const stackKeys = (v: StackValue | undefined): string[] => (v ?? []).map((i) => i.tech).filter(Boolean);

/** Seed value for a stack field from keys. */
export const stackOf = (...keys: string[]): StackValue => keys.map((tech) => ({ tech }));
