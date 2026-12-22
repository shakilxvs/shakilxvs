import {
  ALIGNMENTS,
  RICH_LIMITS as L,
  isPaletteColor,
  type HeadingLevel,
  type RichBlock,
  type RichCell,
  type RichDoc,
  type RichHeading,
  type RichImage,
  type RichInline,
  type RichListItem,
  type RichMark,
  type RichParagraph,
  type RichRow,
  type RichTable,
  type StoredAlign,
} from "./schema";
import { richHref, richImageSrc } from "./urls";

/**
 * Whitelist sanitizer. Builds a new document from untrusted JSON (a form post, a paste, an old
 * row): only known nodes, marks and attributes are copied, everything else is dropped. Unknown
 * wrappers are unwrapped so their text survives; stray text at block level becomes a paragraph.
 * The result is always a valid document for the editor's schema.
 */

type Obj = Record<string, unknown>;
type Ctx = { nodes: number };

const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const int = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n >= min && n <= max ? n : null;
};

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

function cleanText(v: unknown): string {
  if (typeof v !== "string") return "";
  return v.replace(/\r\n?|\n/g, " ").replace(CONTROL, "").slice(0, L.maxText);
}

const SIMPLE_MARKS = ["bold", "italic", "underline", "strike", "code"] as const;
/** Fixed mark order, so equal formatting always serializes the same way. */
const MARK_ORDER = ["link", "textStyle", "bold", "italic", "underline", "strike", "code"] as const;

function marksOf(raw: unknown): RichMark[] {
  const seen = new Map<string, RichMark>();
  for (const r of arr(raw)) {
    const m = obj(r);
    if (!m) continue;
    const type = m.type;
    if ((SIMPLE_MARKS as readonly unknown[]).includes(type)) {
      seen.set(type as string, { type: type as (typeof SIMPLE_MARKS)[number] });
    } else if (type === "link") {
      const href = richHref(obj(m.attrs)?.href);
      if (href) seen.set("link", { type: "link", attrs: { href } });
    } else if (type === "textStyle") {
      const color = obj(m.attrs)?.color;
      if (isPaletteColor(color)) seen.set("textStyle", { type: "textStyle", attrs: { color } });
    }
  }
  // Inline code takes no other formatting (the editor's code mark excludes the rest).
  if (seen.has("code")) return [{ type: "code" }];
  return MARK_ORDER.filter((t) => seen.has(t)).map((t) => seen.get(t)!);
}

const sameMarks = (a?: RichMark[], b?: RichMark[]) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

function mergeText(nodes: RichInline[]): RichInline[] {
  const out: RichInline[] = [];
  for (const n of nodes) {
    const last = out[out.length - 1];
    if (n.type === "text" && last?.type === "text" && sameMarks(last.marks, n.marks)) {
      out[out.length - 1] = { ...last, text: (last.text + n.text).slice(0, L.maxText) };
    } else out.push(n);
  }
  return out;
}

/**
 * The words of a subtree nested too deeply to keep its structure. Walks with its own stack, so
 * no depth of nesting can overflow the call stack.
 */
function flatText(root: Obj, ctx: Ctx): string {
  const parts: string[] = [];
  const stack: unknown[] = [root];
  let size = 0;
  while (stack.length && ctx.nodes < L.maxNodes && size < L.maxText) {
    const cur = stack.pop();
    if (cur === " ") {
      parts.push(" ");
      continue;
    }
    const n = obj(cur);
    ctx.nodes++;
    if (!n) continue;
    if (n.type === "text") {
      const text = cleanText(n.text);
      parts.push(text);
      size += text.length;
    } else {
      // A space after each node keeps the words of neighbouring blocks apart.
      stack.push(" ");
      const kids = arr(n.content);
      for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    }
  }
  return parts.join("").replace(/\s+/g, " ").trim().slice(0, L.maxText);
}

function inline(raw: unknown[], depth: number, ctx: Ctx): RichInline[] {
  const out: RichInline[] = [];
  for (const r of raw) {
    if (++ctx.nodes > L.maxNodes) break;
    const n = obj(r);
    if (!n) continue;
    if (n.type === "text") {
      const text = cleanText(n.text);
      if (!text) continue;
      const marks = marksOf(n.marks);
      out.push(marks.length ? { type: "text", text, marks } : { type: "text", text });
    } else if (n.type === "hardBreak") {
      out.push({ type: "hardBreak" });
    } else if (Array.isArray(n.content)) {
      // Unknown inline wrapper (or a block where inline belongs): keep its text.
      if (depth < L.maxDepth) out.push(...inline(n.content, depth + 1, ctx));
      else {
        const text = flatText(n, ctx);
        if (text) out.push({ type: "text", text });
      }
    }
  }
  return mergeText(out);
}

const alignOf = (attrs: unknown): StoredAlign | undefined => {
  const a = obj(attrs)?.textAlign;
  return (ALIGNMENTS as readonly unknown[]).includes(a) ? (a as StoredAlign) : undefined;
};

export function paragraph(content: RichInline[] = [], align?: StoredAlign): RichParagraph {
  return { type: "paragraph", ...(align ? { attrs: { textAlign: align } } : {}), ...(content.length ? { content } : {}) };
}

function headingLevel(v: unknown): HeadingLevel {
  const n = int(v, 1, 6) ?? 2;
  return Math.min(4, Math.max(2, n)) as HeadingLevel;
}

const isEmptyParagraph = (b: RichBlock) => b.type === "paragraph" && !b.content?.length && !b.attrs;

/** A list item, quote or cell must hold at least one block; list items start with a paragraph. */
function itemContent(blocks: RichBlock[]): RichBlock[] {
  if (!blocks.length) return [paragraph()];
  const [first, ...rest] = blocks;
  if (first.type === "paragraph") return blocks;
  if (first.type === "heading") return [paragraph(first.content ?? [], first.attrs.textAlign), ...rest];
  return [paragraph(), ...blocks];
}

function image(n: Obj): RichImage | null {
  const a = obj(n.attrs);
  const src = richImageSrc(a?.src);
  if (!src) return null;
  const alt = typeof a?.alt === "string" ? a.alt.replace(CONTROL, "").replace(/\s+/g, " ").trim().slice(0, L.maxAlt) : "";
  const width = int(a?.width, 1, L.maxImageSide);
  const height = int(a?.height, 1, L.maxImageSide);
  return { type: "image", attrs: { src, alt, ...(width ? { width } : {}), ...(height ? { height } : {}) } };
}

function table(n: Obj, depth: number, ctx: Ctx): RichTable | null {
  const rows: RichRow[] = [];
  for (const r of arr(n.content).slice(0, L.maxTableRows)) {
    const row = obj(r);
    if (!row || row.type !== "tableRow") continue;
    const cells: RichCell[] = [];
    for (const c of arr(row.content).slice(0, L.maxTableCols)) {
      const cell = obj(c);
      if (!cell || (cell.type !== "tableCell" && cell.type !== "tableHeader")) continue;
      const a = obj(cell.attrs);
      const colspan = int(a?.colspan, 1, L.maxSpan) ?? 1;
      const rowspan = int(a?.rowspan, 1, L.maxSpan) ?? 1;
      const attrs = { ...(colspan > 1 ? { colspan } : {}), ...(rowspan > 1 ? { rowspan } : {}) };
      cells.push({
        type: cell.type,
        ...(Object.keys(attrs).length ? { attrs } : {}),
        content: itemContent(blocks(arr(cell.content), depth + 2, ctx, true)),
      });
    }
    if (cells.length) rows.push({ type: "tableRow", content: cells });
  }
  return rows.length ? { type: "table", content: rows } : null;
}

function block(n: Obj, depth: number, ctx: Ctx, inTable: boolean): RichBlock | RichBlock[] | null {
  switch (n.type) {
    case "paragraph":
      return paragraph(inline(arr(n.content), depth + 1, ctx), alignOf(n.attrs));
    case "heading": {
      const content = inline(arr(n.content), depth + 1, ctx);
      const align = alignOf(n.attrs);
      const h: RichHeading = { type: "heading", attrs: { level: headingLevel(obj(n.attrs)?.level), ...(align ? { textAlign: align } : {}) } };
      return content.length ? { ...h, content } : h;
    }
    case "blockquote": {
      const content = blocks(arr(n.content), depth + 1, ctx, inTable);
      return content.length ? { type: "blockquote", content } : null;
    }
    case "bulletList":
    case "orderedList": {
      const items: RichListItem[] = [];
      for (const r of arr(n.content)) {
        const it = obj(r);
        if (!it) continue;
        const raw = it.type === "listItem" ? arr(it.content) : [it];
        items.push({ type: "listItem", content: itemContent(blocks(raw, depth + 2, ctx, inTable)) });
      }
      if (!items.length) return null;
      if (n.type === "bulletList") return { type: "bulletList", content: items };
      const start = int(obj(n.attrs)?.start, 0, 100_000);
      return { type: "orderedList", ...(start !== null && start !== 1 ? { attrs: { start } } : {}), content: items };
    }
    case "horizontalRule":
      return { type: "horizontalRule" };
    case "image":
      return image(n);
    case "table":
      // No tables inside tables: a nested one gives up its cells' content instead.
      return inTable ? blocks(arr(n.content), depth + 1, ctx, inTable) : table(n, depth, ctx);
    default:
      // Unknown block (or a row or cell out of place): keep what is inside it.
      return Array.isArray(n.content) ? blocks(n.content, depth + 1, ctx, inTable) : null;
  }
}

function blocks(raw: unknown[], depth: number, ctx: Ctx, inTable: boolean): RichBlock[] {
  const out: RichBlock[] = [];
  let pending: unknown[] = [];
  const flush = () => {
    if (!pending.length) return;
    const content = inline(pending, depth, ctx);
    if (content.length) out.push(paragraph(content));
    pending = [];
  };
  for (const r of raw) {
    if (ctx.nodes >= L.maxNodes) break;
    const n = obj(r);
    if (!n) continue;
    if (n.type === "text" || n.type === "hardBreak") {
      pending.push(n);
      continue;
    }
    flush();
    ctx.nodes++;
    if (depth >= L.maxDepth) {
      // Too deep: keep the words, lose the structure.
      const text = flatText(n, ctx);
      if (text) out.push(paragraph([{ type: "text", text }]));
      continue;
    }
    const b = block(n, depth, ctx, inTable);
    if (Array.isArray(b)) out.push(...b);
    else if (b) out.push(b);
  }
  flush();
  return out;
}

/** Builds a clean document from anything shaped like one. Leading and trailing empty paragraphs are dropped. */
export function sanitizeDoc(input: unknown): RichDoc {
  const root = obj(input);
  const content = root ? blocks(arr(root.content), 0, { nodes: 0 }, false) : [];
  let start = 0;
  let end = content.length;
  while (start < end && isEmptyParagraph(content[start])) start++;
  while (end > start && isEmptyParagraph(content[end - 1])) end--;
  return { type: "doc", content: content.slice(start, end) };
}

/**
 * A stored or posted value as a clean document, or null when it is not a document (markdown,
 * plain text, broken JSON). Accepts the JSON string or an already parsed object.
 */
export function parseRichDoc(input: unknown): RichDoc | null {
  let v = input;
  if (typeof v === "string") {
    const s = v.trim();
    if (!s.startsWith("{") || s.length > L.maxJson) return null;
    try {
      v = JSON.parse(s);
    } catch {
      return null;
    }
  }
  const o = obj(v);
  return o && o.type === "doc" ? sanitizeDoc(o) : null;
}

/** True when the value is a stored rich-text document (as opposed to legacy markdown). */
export function isRichDoc(value: unknown): boolean {
  if (typeof value === "string") {
    const s = value.trim();
    if (!s.startsWith("{") || s.length > L.maxJson) return false;
    try {
      return obj(JSON.parse(s))?.type === "doc";
    } catch {
      return false;
    }
  }
  return obj(value)?.type === "doc";
}
