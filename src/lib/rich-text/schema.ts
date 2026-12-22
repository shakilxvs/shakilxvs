/**
 * The rich-text document stored in the CMS long-text columns (posts.body, projects.body, …).
 * It is a ProseMirror/Tiptap document as JSON, limited to the nodes, marks and attributes
 * below. Anything else is dropped by `sanitizeDoc` before it is stored or rendered.
 *
 * Older rows hold markdown (src/lib/markdown.ts). Readers accept both: see `toDoc`.
 */

/** Theme colours text may use. Rendered as `var(--<token>)` on the site, fixed hex in email. */
export const PALETTE = ["ink", "ink2", "accent", "ok", "warn", "danger"] as const;
export type PaletteColor = (typeof PALETTE)[number];

/** Alignments stored on paragraphs and headings. Left is the default and is never stored. */
export const ALIGNMENTS = ["center", "right"] as const;
export type StoredAlign = (typeof ALIGNMENTS)[number];

/** h1 is the page title; the body starts at h2. */
export const HEADING_LEVELS = [2, 3, 4] as const;
export type HeadingLevel = (typeof HEADING_LEVELS)[number];

export const RICH_LIMITS = {
  /** Serialized JSON accepted from a form (characters). */
  maxJson: 1_500_000,
  /** Nesting depth (lists in lists, quotes, tables). Deeper content is flattened to text. */
  maxDepth: 12,
  /** Nodes read from one document; the rest is ignored. */
  maxNodes: 50_000,
  /** Characters in one text node. */
  maxText: 100_000,
  maxHref: 2048,
  maxAlt: 300,
  maxTableRows: 200,
  maxTableCols: 30,
  maxSpan: 30,
  maxImageSide: 20_000,
} as const;

export type RichMark =
  | { type: "bold" | "italic" | "underline" | "strike" | "code" }
  | { type: "link"; attrs: { href: string } }
  | { type: "textStyle"; attrs: { color: PaletteColor } };

export type RichText = { type: "text"; text: string; marks?: RichMark[] };
export type RichHardBreak = { type: "hardBreak" };
export type RichInline = RichText | RichHardBreak;

type AlignAttrs = { textAlign?: StoredAlign };

export type RichParagraph = { type: "paragraph"; attrs?: AlignAttrs; content?: RichInline[] };
export type RichHeading = { type: "heading"; attrs: { level: HeadingLevel } & AlignAttrs; content?: RichInline[] };
export type RichBlockquote = { type: "blockquote"; content: RichBlock[] };
export type RichListItem = { type: "listItem"; content: RichBlock[] };
export type RichBulletList = { type: "bulletList"; content: RichListItem[] };
export type RichOrderedList = { type: "orderedList"; attrs?: { start: number }; content: RichListItem[] };
export type RichRule = { type: "horizontalRule" };
export type RichImage = { type: "image"; attrs: { src: string; alt: string; width?: number; height?: number } };
export type RichCell = { type: "tableCell" | "tableHeader"; attrs?: { colspan?: number; rowspan?: number }; content: RichBlock[] };
export type RichRow = { type: "tableRow"; content: RichCell[] };
export type RichTable = { type: "table"; content: RichRow[] };

export type RichBlock =
  | RichParagraph
  | RichHeading
  | RichBlockquote
  | RichBulletList
  | RichOrderedList
  | RichRule
  | RichImage
  | RichTable;

export type RichDoc = { type: "doc"; content: RichBlock[] };

export const isPaletteColor = (v: unknown): v is PaletteColor => typeof v === "string" && (PALETTE as readonly string[]).includes(v);
