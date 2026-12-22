/**
 * Editable email text (Email → Templates). Each template file declares its words in a COPY
 * object: one entry per piece of text, with the built-in default and an optional hint. `{name}`
 * placeholders are filled from the email's data; `vars` lists the ones a template offers.
 *
 * The owner's wording is stored per template in `email_copy` (src/modules/email/copy-store.ts).
 * Like the footer facts (brand.ts), it is site-wide data that the sender loads before each
 * render (setEmailCopy): React context needs createContext, which the server build lacks.
 * A missing or blank override keeps the default, so an email never renders blank.
 */

/** `kind: "switch"` is an on/off setting stored as text: "on" (the default) or "off". */
export type CopyEntry = { label: string; default: string; hint?: string; multiline?: boolean; kind?: "switch" };
export type CopyDefs = Record<string, CopyEntry>;
export type EmailTextDefs = { copy: CopyDefs; vars: readonly string[] };

/** Declares a template's text, keeping its keys as a type. */
export function defineCopy<K extends string>(copy: Record<K, CopyEntry>, vars: readonly string[] = []) {
  return { copy, vars } as { copy: Record<K, CopyEntry>; vars: readonly string[] };
}

/** Overrides by template name ("_layout" = the shared footer). */
export type CopyOverrides = Record<string, Record<string, string>>;

let current: CopyOverrides = {};

export function setEmailCopy(next: CopyOverrides | undefined): void {
  current = next ?? {};
}

export function emailCopyOverrides(): CopyOverrides {
  return current;
}

/** Fills `{name}` placeholders; unknown ones stay as written. Values are plain text. */
export function fill(text: string, vars: Record<string, string | number | undefined | null> = {}): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => {
    const v = vars[k];
    return v === undefined || v === null ? m : String(v);
  });
}

/**
 * The text reader for one template: `t("heading", { name })` gives the override (or default)
 * with its placeholders filled. `overrides` defaults to what the sender loaded.
 */
export function copyFor<K extends string>(template: string, defs: { copy: Record<K, CopyEntry> }, overrides?: Record<string, string>) {
  const own = overrides ?? current[template] ?? {};
  return (key: K, vars?: Record<string, string | number | undefined | null>): string => {
    const o = own[key];
    const raw = typeof o === "string" && o.trim() ? o : defs.copy[key].default;
    return vars ? fill(raw, vars) : raw;
  };
}

/** Paragraph text that may hold blank-line breaks: one string per paragraph. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
