import { cleanHref, IMAGE_WIDTHS, isLibraryImage, normalize, type Align, type Block, type ImageWidth, type Run } from "@/modules/email/rich";

/**
 * Reads the editor's page (contenteditable) into blocks. Only the allow-listed structure survives:
 * everything else becomes plain text. Also used to clean pasted HTML before it enters the editor.
 */

type Marks = { b?: boolean; i?: boolean; u?: boolean; href?: string };

const BLOCK_TAGS = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "UL", "OL", "LI", "HR", "FIGURE", "TABLE", "SECTION", "ARTICLE", "PRE", "HEADER", "FOOTER"]);
const SKIP = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "IFRAME", "OBJECT", "SVG", "HEAD", "TITLE", "META", "LINK", "BUTTON", "SELECT", "TEXTAREA", "INPUT"]);

function alignOf(el: Element): Align | undefined {
  const a = (el as HTMLElement).style?.textAlign || el.getAttribute("align") || "";
  return a === "center" || a === "right" ? a : undefined;
}

function marksOf(el: HTMLElement, m: Marks): Marks {
  const next = { ...m };
  const tag = el.tagName;
  if (tag === "B" || tag === "STRONG") next.b = true;
  if (tag === "I" || tag === "EM") next.i = true;
  if (tag === "U" || tag === "INS") next.u = true;
  if (tag === "A") {
    const href = cleanHref(el.getAttribute("href") ?? "");
    if (href) next.href = href;
  }
  const st = el.style;
  if (st) {
    const w = st.fontWeight;
    if (w === "bold" || Number(w) >= 600) next.b = true;
    if (w === "normal" || (w && Number(w) > 0 && Number(w) < 600)) next.b = false;
    if (st.fontStyle === "italic") next.i = true;
    if ((st.textDecorationLine || st.textDecoration || "").includes("underline")) next.u = true;
  }
  return next;
}

function pushText(out: Run[], v: string, m: Marks) {
  const text = v.replace(/[\t\r\n ]+/g, " ").replace(/\u00a0/g, " ");
  if (!text) return;
  const run: Run = { v: text };
  if (m.b) run.b = true;
  if (m.i) run.i = true;
  if (m.u) run.u = true;
  if (m.href) run.href = m.href;
  out.push(run);
}

/** Inline content of an element as runs. Nested blocks become line breaks. */
export function runsOf(el: Node, m: Marks = {}, out: Run[] = []): Run[] {
  el.childNodes.forEach((n) => {
    if (n.nodeType === 3) return pushText(out, n.textContent ?? "", m);
    if (n.nodeType !== 1) return;
    const child = n as HTMLElement;
    if (SKIP.has(child.tagName)) return;
    if (child.tagName === "BR") {
      out.push({ v: "\n" });
      return;
    }
    if (child.tagName === "IMG" || child.tagName === "FIGURE") return;
    const isBlock = BLOCK_TAGS.has(child.tagName);
    if (isBlock && out.length && out.at(-1)!.v !== "\n") out.push({ v: "\n" });
    runsOf(child, marksOf(child, m), out);
  });
  return out;
}

function trimRuns(rs: Run[]): Run[] {
  const out = [...rs];
  while (out[0] && (out[0].v === "\n" || !out[0].v.trim())) out.shift();
  while (out.at(-1) && (out.at(-1)!.v === "\n" || !out.at(-1)!.v.trim())) out.pop();
  if (out[0]) out[0] = { ...out[0], v: out[0].v.replace(/^\s+/, "") };
  const last = out.at(-1);
  if (last) out[out.length - 1] = { ...last, v: last.v.replace(/\s+$/, "") };
  return out;
}

const asWidth = (v: string | undefined): ImageWidth => {
  const n = Number(v);
  return (IMAGE_WIDTHS as readonly number[]).includes(n) ? (n as ImageWidth) : 100;
};
const asAlign = (v: string | undefined): Align => (v === "center" || v === "right" ? v : "left");

function figureBlock(el: HTMLElement): Block | null {
  const d = el.dataset;
  if (d.block === "button") {
    const href = cleanHref(d.href ?? "");
    const label = (d.label ?? "").trim().slice(0, 60);
    return href && label ? { t: "button", label, href, align: asAlign(d.align) } : null;
  }
  if (d.block === "image") {
    const src = d.src ?? "";
    if (!isLibraryImage(src)) return null;
    const href = d.href ? cleanHref(d.href) : null;
    return { t: "image", src, alt: (d.alt ?? "").slice(0, 200), width: asWidth(d.width), align: asAlign(d.align), ...(href ? { href } : {}) };
  }
  return null;
}

/** The blocks in an element (the editor root, or a pasted fragment's body). */
export function domToBlocks(root: Node): Block[] {
  const blocks: Block[] = [];
  let pending: Run[] = [];
  const flush = () => {
    const runs = trimRuns(pending);
    if (runs.length) blocks.push({ t: "p", runs });
    pending = [];
  };
  const walk = (parent: Node) => {
    parent.childNodes.forEach((n) => {
      if (n.nodeType === 3) {
        pushText(pending, n.textContent ?? "", {});
        return;
      }
      if (n.nodeType !== 1) return;
      const el = n as HTMLElement;
      const tag = el.tagName;
      if (SKIP.has(tag)) return;
      if (!BLOCK_TAGS.has(tag) && tag !== "BR" && tag !== "IMG") {
        runsOf({ childNodes: [el] as unknown as NodeListOf<ChildNode> } as Node, {}, pending);
        return;
      }
      if (tag === "BR") {
        flush();
        return;
      }
      flush();
      switch (tag) {
        case "HR":
          blocks.push({ t: "hr" });
          return;
        case "IMG": {
          const src = el.getAttribute("src") ?? "";
          if (isLibraryImage(src)) blocks.push({ t: "image", src, alt: el.getAttribute("alt") ?? "", width: 100, align: "left" });
          return;
        }
        case "FIGURE": {
          const b = figureBlock(el);
          if (b) blocks.push(b);
          else walk(el);
          return;
        }
        case "UL":
        case "OL": {
          const items = [...el.children].filter((c) => c.tagName === "LI").map((li) => trimRuns(runsOf(li)));
          const kept = items.filter((i) => i.length);
          if (kept.length) blocks.push({ t: tag === "UL" ? "ul" : "ol", items: kept });
          return;
        }
        case "LI": {
          const runs = trimRuns(runsOf(el));
          if (runs.length) blocks.push({ t: "ul", items: [runs] });
          return;
        }
        case "BLOCKQUOTE": {
          const runs = trimRuns(runsOf(el));
          if (runs.length) blocks.push({ t: "quote", runs });
          return;
        }
        case "H1":
        case "H2":
          blocks.push({ t: "h2", runs: trimRuns(runsOf(el)), ...(alignOf(el) ? { align: alignOf(el) } : {}) });
          return;
        case "H3":
        case "H4":
        case "H5":
        case "H6":
          blocks.push({ t: "h3", runs: trimRuns(runsOf(el)), ...(alignOf(el) ? { align: alignOf(el) } : {}) });
          return;
        default: {
          // P, DIV and other containers: a paragraph, unless it holds blocks of its own.
          const hasBlocks = [...el.children].some((c) => BLOCK_TAGS.has(c.tagName));
          if (hasBlocks) {
            walk(el);
            return;
          }
          const runs = trimRuns(runsOf(el));
          const align = alignOf(el);
          blocks.push({ t: "p", runs, ...(align ? { align } : {}) });
        }
      }
    });
  };
  walk(root);
  flush();
  // Keep empty paragraphs between content (deliberate spacing) but merge repeats.
  const out: Block[] = [];
  for (const b of blocks) {
    const empty = b.t === "p" && b.runs.length === 0;
    const prev = out.at(-1);
    if (empty && prev?.t === "p" && prev.runs.length === 0) continue;
    out.push(b);
  }
  return normalize(out);
}
