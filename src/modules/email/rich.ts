import { z } from "zod";

/**
 * The words written in the email editor, as a small tree of what an email may hold. The browser
 * turns the editor's page into these blocks; the server validates them with `richBodySchema` and
 * renders them itself (emails/_components/rich.tsx), so no HTML from the browser is ever sent.
 *
 * Pure module: used by the editor (client), the server actions and the email templates.
 */

export type Run = {
  /** Text, or "\n" for a line break. */
  v: string;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  /** Link target: https, http, mailto: or tel:. */
  href?: string;
};

export type Align = "left" | "center" | "right";
export const IMAGE_WIDTHS = [25, 50, 75, 100] as const;
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

export type Block =
  | { t: "p"; runs: Run[]; align?: Align }
  | { t: "h2"; runs: Run[]; align?: Align }
  | { t: "h3"; runs: Run[]; align?: Align }
  | { t: "quote"; runs: Run[] }
  | { t: "ul"; items: Run[][] }
  | { t: "ol"; items: Run[][] }
  | { t: "hr" }
  | { t: "button"; label: string; href: string; align: Align }
  | { t: "image"; src: string; alt: string; width: ImageWidth; align: Align; href?: string };

export const RICH_LIMITS = { blocks: 300, text: 20_000, images: 12, href: 2_000, alt: 200, label: 60 } as const;

const LINK = /^(https?:\/\/[^\s<>"]+|mailto:[^\s<>"]+@[^\s<>"]+|tel:\+?[0-9 ()-]{3,30})$/i;

/** A safe link target or null. Bare domains get https://. */
export function cleanHref(raw: string): string | null {
  let v = raw.trim();
  if (!v) return null;
  if (/^[^\s:/]+@[^\s:/]+\.[a-z]{2,}$/i.test(v)) v = `mailto:${v}`;
  else if (/^\+?[0-9][0-9 ()-]{5,}$/.test(v)) v = `tel:${v.replace(/\s+/g, "")}`;
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = `https://${v.replace(/^\/+/, "")}`;
  if (v.length > RICH_LIMITS.href || !LINK.test(v)) return null;
  return v;
}

/** Pictures come only from the site's Cloudinary library (signed uploads), never arbitrary hosts. */
export function isLibraryImage(src: string): boolean {
  return /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/[^\s"<>]+$/i.test(src);
}

const href = z.string().max(RICH_LIMITS.href).refine((v) => cleanHref(v) === v, { error: "Use a full link (https://, mailto: or tel:)." });
const run = z.strictObject({
  v: z.string().max(RICH_LIMITS.text),
  b: z.boolean().optional(),
  i: z.boolean().optional(),
  u: z.boolean().optional(),
  href: href.optional(),
});
const runs = z.array(run).max(2_000);
const align = z.enum(["left", "center", "right"]);

const block = z.discriminatedUnion("t", [
  z.strictObject({ t: z.literal("p"), runs, align: align.optional() }),
  z.strictObject({ t: z.literal("h2"), runs, align: align.optional() }),
  z.strictObject({ t: z.literal("h3"), runs, align: align.optional() }),
  z.strictObject({ t: z.literal("quote"), runs }),
  z.strictObject({ t: z.literal("ul"), items: z.array(runs).min(1).max(100) }),
  z.strictObject({ t: z.literal("ol"), items: z.array(runs).min(1).max(100) }),
  z.strictObject({ t: z.literal("hr") }),
  z.strictObject({ t: z.literal("button"), label: z.string().trim().min(1).max(RICH_LIMITS.label), href, align }),
  z.strictObject({
    t: z.literal("image"),
    src: z.string().max(RICH_LIMITS.href).refine(isLibraryImage, { error: "Pictures must come from the media library." }),
    alt: z.string().max(RICH_LIMITS.alt),
    width: z.union(IMAGE_WIDTHS.map((w) => z.literal(w)) as [z.ZodLiteral<25>, z.ZodLiteral<50>, z.ZodLiteral<75>, z.ZodLiteral<100>]),
    align,
    href: href.optional(),
  }),
]);

/** The editor's blocks, checked: shape, links, picture hosts and size limits. */
export const richBodySchema = z
  .array(block)
  .max(RICH_LIMITS.blocks, { error: "That message is too long." })
  .superRefine((blocks, ctx) => {
    if (textLength(blocks) > RICH_LIMITS.text) ctx.addIssue({ code: "custom", message: `Keep the message under ${RICH_LIMITS.text.toLocaleString("en")} characters.` });
    if (blocks.filter((b) => b.t === "image").length > RICH_LIMITS.images) ctx.addIssue({ code: "custom", message: `Use at most ${RICH_LIMITS.images} pictures.` });
  }) as unknown as z.ZodType<Block[]>;

/** Parses the editor's JSON field. Returns null for anything that isn't valid blocks. */
export function parseRichBody(json: unknown): { ok: true; blocks: Block[] } | { ok: false; message: string } {
  let value: unknown = json;
  if (typeof json === "string") {
    if (json.length > 400_000) return { ok: false, message: "That message is too long." };
    try {
      value = JSON.parse(json || "[]");
    } catch {
      return { ok: false, message: "The message couldn't be read. Reload and try again." };
    }
  }
  const parsed = richBodySchema.safeParse(value);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "The message couldn't be read." };
  return { ok: true, blocks: normalize(parsed.data) };
}

/** Drops empty runs and empty trailing paragraphs; merges neighbouring runs with the same marks. */
export function normalize(blocks: Block[]): Block[] {
  const tidy = (rs: Run[]) => {
    const out: Run[] = [];
    for (const r of rs) {
      if (!r.v) continue;
      const prev = out.at(-1);
      if (prev && prev.v !== "\n" && r.v !== "\n" && !!prev.b === !!r.b && !!prev.i === !!r.i && !!prev.u === !!r.u && prev.href === r.href) prev.v += r.v;
      else out.push({ ...r });
    }
    while (out.at(-1)?.v === "\n") out.pop();
    return out;
  };
  const mapped = blocks.map((b): Block => {
    if (b.t === "p" || b.t === "h2" || b.t === "h3" || b.t === "quote") return { ...b, runs: tidy(b.runs) };
    if (b.t === "ul" || b.t === "ol") return { ...b, items: b.items.map(tidy).filter((i) => i.length) };
    return b;
  });
  const kept = mapped.filter((b) => !((b.t === "ul" || b.t === "ol") && b.items.length === 0));
  while (kept.length && isEmptyText(kept.at(-1)!)) kept.pop();
  while (kept.length && isEmptyText(kept[0]!)) kept.shift();
  return kept;
}

function isEmptyText(b: Block): boolean {
  return (b.t === "p" || b.t === "h2" || b.t === "h3" || b.t === "quote") && b.runs.every((r) => !r.v.trim());
}

export function isEmptyBody(blocks: Block[]): boolean {
  return normalize(blocks).length === 0;
}

const runsText = (rs: Run[]) => rs.map((r) => r.v).join("");

function textLength(blocks: Block[]): number {
  let n = 0;
  for (const b of blocks) {
    if ("runs" in b) n += runsText(b.runs).length;
    else if ("items" in b) n += b.items.reduce((s, i) => s + runsText(i).length, 0);
    else if (b.t === "button") n += b.label.length;
    else if (b.t === "image") n += b.alt.length;
  }
  return n;
}

/** Plain-text version of the blocks (preheader fallback, search, tests). */
export function blocksToText(blocks: Block[]): string {
  return blocks
    .map((b) => {
      switch (b.t) {
        case "p":
        case "h2":
        case "h3":
          return runsText(b.runs);
        case "quote":
          return runsText(b.runs)
            .split("\n")
            .map((l) => `> ${l}`)
            .join("\n");
        case "ul":
          return b.items.map((i) => `- ${runsText(i)}`).join("\n");
        case "ol":
          return b.items.map((i, n) => `${n + 1}. ${runsText(i)}`).join("\n");
        case "hr":
          return "---";
        case "button":
          return `${b.label}: ${b.href}`;
        case "image":
          return b.alt ? `[${b.alt}]` : "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

/** First words of the message, for an inbox preview line when no preheader is set. */
export function firstLine(blocks: Block[], max = 140): string {
  for (const b of blocks) {
    const text = "runs" in b ? runsText(b.runs) : "items" in b ? runsText(b.items[0] ?? []) : "";
    const line = text.replace(/\s+/g, " ").trim();
    if (line) return line.length > max ? `${line.slice(0, max - 1)}…` : line;
  }
  return "";
}

/** Blocks from plain text (one paragraph per blank-line-separated chunk). Used for old markdown bodies. */
export function textToBlocks(text: string): Block[] {
  return text
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => ({
      t: "p" as const,
      runs: chunk.split("\n").flatMap((line, i) => (i ? [{ v: "\n" }, { v: line }] : [{ v: line }])),
    }));
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function runsHtml(rs: Run[]): string {
  return rs
    .map((r) => {
      if (r.v === "\n") return "<br>";
      let h = esc(r.v);
      if (r.b) h = `<b>${h}</b>`;
      if (r.i) h = `<i>${h}</i>`;
      if (r.u) h = `<u>${h}</u>`;
      if (r.href) h = `<a href="${esc(r.href)}">${h}</a>`;
      return h;
    })
    .join("");
}

const alignAttr = (a?: Align) => (a && a !== "left" ? ` style="text-align:${a}"` : "");

/**
 * The editor's HTML for stored blocks (loading a draft or a template back). Buttons and pictures
 * become non-editable figures that carry their settings in data attributes.
 */
export function blocksToEditorHtml(blocks: Block[]): string {
  if (!blocks.length) return "<p><br></p>";
  return blocks
    .map((b) => {
      switch (b.t) {
        case "p":
          return `<p${alignAttr(b.align)}>${runsHtml(b.runs) || "<br>"}</p>`;
        case "h2":
        case "h3":
          return `<${b.t}${alignAttr(b.align)}>${runsHtml(b.runs) || "<br>"}</${b.t}>`;
        case "quote":
          return `<blockquote>${runsHtml(b.runs) || "<br>"}</blockquote>`;
        case "ul":
        case "ol":
          return `<${b.t}>${b.items.map((i) => `<li>${runsHtml(i) || "<br>"}</li>`).join("")}</${b.t}>`;
        case "hr":
          return "<hr>";
        case "button":
          return `<figure contenteditable="false" data-block="button" data-href="${esc(b.href)}" data-label="${esc(b.label)}" data-align="${b.align}"><span class="ce-btn">${esc(b.label)}</span></figure>`;
        case "image":
          return `<figure contenteditable="false" data-block="image" data-src="${esc(b.src)}" data-alt="${esc(b.alt)}" data-width="${b.width}" data-align="${b.align}"${b.href ? ` data-href="${esc(b.href)}"` : ""}><img src="${esc(b.src)}" alt="${esc(b.alt)}"></figure>`;
      }
    })
    .join("");
}
