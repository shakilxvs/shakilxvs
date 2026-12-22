import { DOC_KINDS, type AssistantDoc, type DocKind } from "./search";

/**
 * What the assistant may not answer from (Admin → Assistant → What it can use): whole content
 * types and single pages. Excluded pages leave the search index, so neither the model nor the
 * search-only answers can quote or link them. Stored in assistant_settings.exclude; any stored
 * JSON reads (unknown kinds and bad paths are dropped). Pure.
 */
export type AssistantExclude = { kinds: DocKind[]; urls: string[] };

export const NO_EXCLUDE: AssistantExclude = { kinds: [], urls: [] };

export const KIND_LABELS: Record<DocKind, string> = {
  service: "Services",
  project: "Work (case studies)",
  insight: "Insights",
  job: "Open roles",
  person: "Team profiles",
  product: "Shop products",
  faq: "Service FAQs",
  page: "Main pages (about, contact, pay…)",
};

const MAX_URLS = 300;

/** "/work/x/" → "/work/x"; absolute URLs keep their origin (the shop subdomain). */
export function normalisePath(url: string): string {
  const u = url.trim();
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u.replace(/\/+$/, "") || u;
  const p = (u.startsWith("/") ? u : `/${u}`).replace(/[?#].*$/, "");
  return p.length > 1 ? p.replace(/\/+$/, "") : p;
}

export function resolveExclude(stored: unknown): AssistantExclude {
  const o = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  const kinds = Array.isArray(o.kinds) ? o.kinds.filter((k): k is DocKind => (DOC_KINDS as readonly string[]).includes(k as string)) : [];
  const urls = Array.isArray(o.urls)
    ? [...new Set(o.urls.filter((u): u is string => typeof u === "string").map(normalisePath).filter((u) => u && u.length <= 400))].slice(0, MAX_URLS)
    : [];
  return { kinds: [...new Set(kinds)], urls };
}

/**
 * True when the doc may be used. A path ending in "/*" excludes everything under it
 * ("/insights/*" leaves the insights list page in, every article out).
 */
export function allowed(doc: Pick<AssistantDoc, "kind" | "url">, ex: AssistantExclude): boolean {
  if (ex.kinds.includes(doc.kind)) return false;
  const url = normalisePath(doc.url);
  for (const rule of ex.urls) {
    if (rule.endsWith("/*") ? url.startsWith(rule.slice(0, -1)) : url === rule) return false;
  }
  return true;
}

export function applyExclude<T extends Pick<AssistantDoc, "kind" | "url">>(docs: T[], ex: AssistantExclude): T[] {
  if (!ex.kinds.length && !ex.urls.length) return docs;
  return docs.filter((d) => allowed(d, ex));
}
