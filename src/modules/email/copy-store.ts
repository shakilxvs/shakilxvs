import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import type { CopyOverrides } from "../../../emails/_components/copy";
import { emailCopy } from "./schema";
import { templateText, type TemplateName } from "./templates";

/**
 * The owner's wording for system emails (Email → Templates). One row per template; `_layout` is
 * the shared footer. Plain functions taking a Db, so they are tested on PGlite.
 */

export type TextTarget = TemplateName | "_layout";

export async function listEmailCopy(db: Db): Promise<CopyOverrides> {
  const rows = await db.select({ template: emailCopy.template, copy: emailCopy.copy }).from(emailCopy);
  return Object.fromEntries(rows.map((r) => [r.template, clean(r.template, r.copy)]));
}

/** Keeps only known, non-blank keys within the template's limits, so stray data never renders. */
export function clean(template: string, copy: unknown): Record<string, string> {
  const defs = templateText(template as TextTarget);
  if (!defs || !copy || typeof copy !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(copy as Record<string, unknown>)) {
    if (!Object.hasOwn(defs.copy, k) || typeof v !== "string") continue;
    // A switch is "on" or "off"; anything else falls back to its default.
    if (defs.copy[k]!.kind === "switch") {
      if (v === "on" || v === "off") out[k] = v;
      continue;
    }
    if (v.trim()) out[k] = v.slice(0, TEXT_MAX);
  }
  return out;
}

export const TEXT_MAX = 2000;

/**
 * Saves a template's wording in full: keys equal to the default, or blank, are dropped so the
 * built-in text (and any later improvement to it) keeps applying. Empty = the row is removed.
 */
export async function saveEmailCopy(db: Db, template: TextTarget, values: Record<string, string>, actorId: string | null) {
  const defs = templateText(template);
  if (!defs) throw new Error("This email has no fixed text.");
  const copy: Record<string, string> = {};
  for (const [k, entry] of Object.entries(defs.copy)) {
    const v = (values[k] ?? "").replace(/\r\n/g, "\n");
    if (entry.kind === "switch") {
      const on = v.trim();
      if ((on === "on" || on === "off") && on !== entry.default) copy[k] = on;
      continue;
    }
    if (v.trim() && v.trim() !== entry.default.trim()) copy[k] = v.slice(0, TEXT_MAX);
  }
  if (!Object.keys(copy).length) {
    await db.delete(emailCopy).where(eq(emailCopy.template, template));
    return copy;
  }
  await db
    .insert(emailCopy)
    .values({ template, copy, updatedBy: actorId })
    .onConflictDoUpdate({ target: emailCopy.template, set: { copy, updatedBy: actorId, updatedAt: new Date() } });
  return copy;
}
