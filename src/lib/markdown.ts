/**
 * A small, safe markdown subset for CMS text. It produces typed blocks that the pages render
 * as React elements: no HTML strings are ever injected.
 *
 * Blocks: `## h2`, `### h3`, `> quote`, `- item` / `* item`, `1. item`, paragraphs
 * (blank line between). Inline: **bold**, *italic*, `code`, [text](https://link).
 */

export type MdBlock =
  | { type: "p" | "h2" | "h3" | "blockquote"; text: string }
  | { type: "ul" | "ol"; items: string[] };

export function markdownToBlocks(md: string): MdBlock[] {
  const blocks: MdBlock[] = [];
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  let para: string[] = [];
  let list: { type: "ul" | "ol"; items: string[] } | null = null;
  let quote: string[] = [];

  const flush = () => {
    if (para.length) blocks.push({ type: "p", text: para.join(" ").trim() });
    if (list) blocks.push(list);
    if (quote.length) blocks.push({ type: "blockquote", text: quote.join(" ").trim() });
    para = [];
    list = null;
    quote = [];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const t = line.trim();
    if (!t) {
      flush();
      continue;
    }
    let m: RegExpMatchArray | null;
    if ((m = t.match(/^(#{2,3})\s+(.+)$/))) {
      flush();
      blocks.push({ type: m[1].length === 2 ? "h2" : "h3", text: m[2].trim() });
    } else if ((m = t.match(/^#\s+(.+)$/))) {
      // A single # is treated as h2: the page title is the only h1.
      flush();
      blocks.push({ type: "h2", text: m[1].trim() });
    } else if ((m = t.match(/^>\s?(.*)$/))) {
      if (para.length || list) flush();
      quote.push(m[1]);
    } else if ((m = t.match(/^[-*+]\s+(.+)$/)) || (m = t.match(/^\d+[.)]\s+(.+)$/))) {
      const type = /^\d/.test(t) ? "ol" : "ul";
      if (para.length || quote.length || (list && list.type !== type)) flush();
      list ??= { type, items: [] };
      list.items.push(m[1].trim());
    } else if (list && /^\s{2,}\S/.test(raw)) {
      // Indented continuation of the last list item.
      list.items[list.items.length - 1] += ` ${t}`;
    } else {
      if (list || quote.length) flush();
      para.push(t);
    }
  }
  flush();
  return blocks;
}

export function blocksToMarkdown(blocks: readonly MdBlock[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case "h2":
          return `## ${b.text}`;
        case "h3":
          return `### ${b.text}`;
        case "blockquote":
          return `> ${b.text}`;
        case "ul":
          return b.items.map((i) => `- ${i}`).join("\n");
        case "ol":
          return b.items.map((i, n) => `${n + 1}. ${i}`).join("\n");
        case "p":
          // Seed paragraphs may hold line breaks meaning separate paragraphs.
          return b.text
            .split(/\n+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .join("\n\n");
      }
    })
    .join("\n\n");
}

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong" | "em" | "code"; text: string }
  | { kind: "link"; text: string; href: string };

const INLINE_RE = /\*\*(.+?)\*\*|\*(?!\s)(.+?)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Only http(s), mailto and same-site paths become links; anything else stays text. */
export function safeHref(href: string): string | null {
  // Browsers read a backslash as a slash and drop tabs and newlines inside URLs, so a path that
  // starts slash-backslash, or slash-tab-slash, leaves the site. Refuse those characters outright.
  // eslint-disable-next-line no-control-regex
  if (/[\\\s\x00-\x1f\x7f]/.test(href)) return null;
  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) return href;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  return null;
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ kind: "text", text: text.slice(last, i) });
    if (m[1] !== undefined) out.push({ kind: "strong", text: m[1] });
    else if (m[2] !== undefined) out.push({ kind: "em", text: m[2] });
    else if (m[3] !== undefined) out.push({ kind: "code", text: m[3] });
    else {
      const href = safeHref(m[5]);
      out.push(href ? { kind: "link", text: m[4], href } : { kind: "text", text: m[0] });
    }
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

/** Plain text (for excerpts, search and llms.txt). */
export function stripInline(text: string): string {
  return parseInline(text)
    .map((p) => p.text)
    .join("");
}

/** Reading time at about 220 words a minute, at least 1. */
export function readingMinutes(md: string): number {
  const words = md.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
