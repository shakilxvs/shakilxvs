import { markdownToBlocks, parseInline, stripInline } from "../markdown";
import { isRichDoc, paragraph, parseRichDoc, sanitizeDoc } from "./sanitize";
import { type RichBlock, type RichDoc, type RichInline, type RichMark } from "./schema";

export const EMPTY_DOC: RichDoc = { type: "doc", content: [] };

function inlineFromMarkdown(text: string): RichInline[] {
  return parseInline(text).map((p): RichInline => {
    const marks: RichMark[] =
      p.kind === "strong"
        ? [{ type: "bold" }]
        : p.kind === "em"
          ? [{ type: "italic" }]
          : p.kind === "code"
            ? [{ type: "code" }]
            : p.kind === "link"
              ? [{ type: "link", attrs: { href: p.href } }]
              : [];
    return marks.length ? { type: "text", text: p.text, marks } : { type: "text", text: p.text };
  });
}

/**
 * Converts the CMS markdown subset (src/lib/markdown.ts) to a document. Nothing is lost: the
 * document renders to the same HTML as the markdown did (see tests/unit/rich-text.test.ts).
 */
export function markdownToDoc(md: string): RichDoc {
  const content = markdownToBlocks(md).map((b): RichBlock => {
    switch (b.type) {
      case "h2":
      case "h3":
        return { type: "heading", attrs: { level: b.type === "h2" ? 2 : 3 }, content: inlineFromMarkdown(b.text) };
      case "blockquote":
        return { type: "blockquote", content: [paragraph(inlineFromMarkdown(b.text))] };
      case "ul":
      case "ol":
        return {
          type: b.type === "ul" ? "bulletList" : "orderedList",
          content: b.items.map((item) => ({ type: "listItem", content: [paragraph(inlineFromMarkdown(item))] })),
        } as RichBlock;
      default:
        return paragraph(inlineFromMarkdown(b.text));
    }
  });
  // Runs through the sanitizer so links, marks and empty nodes follow the same rules as edits.
  return sanitizeDoc({ type: "doc", content });
}

/** Any stored value (document JSON, legacy markdown, plain text, null) as a clean document. */
export function toDoc(value: unknown): RichDoc {
  if (value == null || value === "") return EMPTY_DOC;
  const doc = parseRichDoc(value);
  if (doc) return doc;
  return typeof value === "string" ? markdownToDoc(value) : EMPTY_DOC;
}

export const isEmptyDoc = (doc: RichDoc) => doc.content.length === 0;

/** The stored form: compact JSON, or "" for an empty document. */
export function serializeDoc(doc: RichDoc): string {
  return isEmptyDoc(doc) ? "" : JSON.stringify(doc);
}

/** Accepts markdown or document JSON (never trusted) and returns the value to store. */
export function normalizeRichText(value: unknown): string {
  return serializeDoc(toDoc(value));
}

/**
 * Characters as the editor counts them (text plus one per line break, image or divider), so
 * the server's limit never rejects what the editor's counter allowed.
 */
export function richTextLength(doc: RichDoc): number {
  let n = 0;
  const walk = (nodes: readonly unknown[] | undefined) => {
    for (const raw of nodes ?? []) {
      const node = raw as { type: string; text?: string; content?: unknown[] };
      if (node.type === "text") n += node.text?.length ?? 0;
      else if (node.type === "hardBreak" || node.type === "image" || node.type === "horizontalRule") n += 1;
      else walk(node.content);
    }
  };
  walk(doc.content);
  return n;
}

function inlineText(nodes: readonly RichInline[] | undefined): string {
  return (nodes ?? []).map((n) => (n.type === "text" ? n.text : "\n")).join("");
}

function blockText(b: RichBlock): string {
  switch (b.type) {
    case "paragraph":
    case "heading":
      return inlineText(b.content);
    case "blockquote":
      return blocksText(b.content, "\n");
    case "bulletList":
    case "orderedList":
      return b.content.map((li) => blocksText(li.content, "\n")).join("\n");
    case "table":
      return b.content.map((row) => row.content.map((cell) => blocksText(cell.content, " ")).join(" | ")).join("\n");
    case "image":
    case "horizontalRule":
      return "";
  }
}

function blocksText(blocks: readonly RichBlock[], sep: string): string {
  return blocks
    .map(blockText)
    .map((t) => t.trim())
    .filter(Boolean)
    .join(sep);
}

/**
 * Plain text of a stored value, for search, reading time, meta descriptions and the assistant
 * index. Blocks are separated by a blank line, list items by a line break.
 */
export function contentToPlainText(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value === "string" && !isRichDoc(value)) {
    return markdownToBlocks(value)
      .map((b) => ("text" in b ? stripInline(b.text) : b.items.map(stripInline).join("\n")))
      .map((t) => t.trim())
      .filter(Boolean)
      .join("\n\n");
  }
  return blocksText(toDoc(value).content, "\n\n");
}
