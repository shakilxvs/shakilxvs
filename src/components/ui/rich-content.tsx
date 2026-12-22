import { Fragment, type CSSProperties, type ReactNode } from "react";
import { InlineText } from "@/components/ui/inline-text";
import cloudinaryLoader from "@/lib/cloudinary-loader";
import { markdownToBlocks } from "@/lib/markdown";
import { parseRichDoc } from "@/lib/rich-text/sanitize";
import type { RichBlock, RichCell, RichDoc, RichImage, RichInline, RichMark, RichTable } from "@/lib/rich-text/schema";
import s from "./rich-content.module.css";

/**
 * Renders a CMS long-text value as React elements, never as an HTML string. The value is either
 * a rich-text document (JSON, re-sanitized here) or legacy markdown, which keeps its original
 * renderer. Returns the blocks only: the page wraps them in its own prose class.
 */
export function RichContent({ value }: { value: string | null | undefined }) {
  if (!value) return null;
  const doc = parseRichDoc(value);
  return doc ? <RichDocBlocks doc={doc} /> : <MarkdownBlocks text={value} />;
}

/** The legacy markdown renderer (unchanged output; the document renderer below matches it). */
export function MarkdownBlocks({ text }: { text: string }) {
  return markdownToBlocks(text).flatMap((b, i) => {
    switch (b.type) {
      case "h2":
        return [
          <h2 key={i}>
            <InlineText text={b.text} />
          </h2>,
        ];
      case "h3":
        return [
          <h3 key={i}>
            <InlineText text={b.text} />
          </h3>,
        ];
      case "blockquote":
        return [
          <blockquote key={i}>
            <InlineText text={b.text} />
          </blockquote>,
        ];
      case "ul":
      case "ol": {
        const List = b.type;
        return [
          <List key={i}>
            {b.items.map((item, j) => (
              <li key={j}>
                <InlineText text={item} />
              </li>
            ))}
          </List>,
        ];
      }
      default:
        return b.text
          .split(/\n+/)
          .filter((t) => t.trim())
          .map((t, j) => (
            <p key={`${i}-${j}`}>
              <InlineText text={t} />
            </p>
          ));
    }
  });
}

export function RichDocBlocks({ doc }: { doc: RichDoc }) {
  return <>{blocks(doc.content)}</>;
}

const alignStyle = (a?: "center" | "right"): CSSProperties | undefined => (a ? { textAlign: a } : undefined);

function mark(m: RichMark, child: ReactNode): ReactNode {
  switch (m.type) {
    case "bold":
      return <strong>{child}</strong>;
    case "italic":
      return <em>{child}</em>;
    case "underline":
      return <u>{child}</u>;
    case "strike":
      return <s>{child}</s>;
    case "code":
      return <code>{child}</code>;
    case "textStyle":
      return <span style={{ color: `var(--${m.attrs.color})` }}>{child}</span>;
    case "link": {
      const external = /^https?:/i.test(m.attrs.href);
      return (
        <a href={m.attrs.href} {...(external ? { rel: "noopener noreferrer", target: "_blank" } : {})}>
          {child}
        </a>
      );
    }
  }
}

function inline(nodes: readonly RichInline[] | undefined): ReactNode[] {
  return (nodes ?? []).map((n, i) => {
    if (n.type === "hardBreak") return <br key={i} />;
    // Marks are stored outermost first (link, colour, bold … code), so wrap from the inside out.
    const out = (n.marks ?? []).reduceRight<ReactNode>((child, m) => mark(m, child), n.text);
    return typeof out === "string" ? out : <Fragment key={i}>{out}</Fragment>;
  });
}

/** A list item, quote or cell holding one plain paragraph renders its text directly (a tight list). */
function container(content: readonly RichBlock[]): ReactNode {
  const [only] = content;
  return content.length === 1 && only.type === "paragraph" && !only.attrs ? inline(only.content) : blocks(content);
}

const SRC_WIDTHS = [480, 800, 1200, 1600];

function Figure({ node }: { node: RichImage }) {
  const { src, alt, width, height } = node.attrs;
  return (
    <figure className={s.figure}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary resizes (srcSet from the shared loader); sizes vary per page */}
      <img
        src={cloudinaryLoader({ src, width: 1200 })}
        srcSet={SRC_WIDTHS.map((w) => `${cloudinaryLoader({ src, width: w })} ${w}w`).join(", ")}
        sizes="(min-width: 800px) 760px, 100vw"
        alt={alt}
        {...(width && height ? { width, height } : {})}
        loading="lazy"
        decoding="async"
      />
    </figure>
  );
}

function cell(c: RichCell, row: number, col: number, key: number) {
  const span = { ...(c.attrs?.colspan ? { colSpan: c.attrs.colspan } : {}), ...(c.attrs?.rowspan ? { rowSpan: c.attrs.rowspan } : {}) };
  return c.type === "tableHeader" ? (
    <th key={key} scope={row === 0 ? "col" : col === 0 ? "row" : undefined} {...span}>
      {container(c.content)}
    </th>
  ) : (
    <td key={key} {...span}>
      {container(c.content)}
    </td>
  );
}

function Table({ node }: { node: RichTable }) {
  const [first, ...rest] = node.content;
  const headRow = first.content.every((c) => c.type === "tableHeader");
  const rows = (list: typeof node.content, offset: number) =>
    list.map((r, i) => <tr key={i}>{r.content.map((c, j) => cell(c, i + offset, j, j))}</tr>);
  return (
    // A wide table scrolls inside its own box; focusable so keyboard users can scroll it.
    <div className={s.table} role="region" aria-label="Table" tabIndex={0}>
      <table>
        {headRow ? <thead>{rows([first], 0)}</thead> : null}
        <tbody>{headRow ? rows(rest, 1) : rows(node.content, 0)}</tbody>
      </table>
    </div>
  );
}

function blocks(content: readonly RichBlock[]): ReactNode[] {
  return content.map((b, i) => {
    switch (b.type) {
      case "paragraph":
        // Empty paragraphs are editor spacing; the page's prose rhythm handles spacing.
        return b.content?.length ? (
          <p key={i} style={alignStyle(b.attrs?.textAlign)}>
            {inline(b.content)}
          </p>
        ) : null;
      case "heading": {
        const H = `h${b.attrs.level}` as "h2" | "h3" | "h4";
        return b.content?.length ? (
          <H key={i} style={alignStyle(b.attrs.textAlign)}>
            {inline(b.content)}
          </H>
        ) : null;
      }
      case "blockquote":
        return <blockquote key={i}>{container(b.content)}</blockquote>;
      case "bulletList":
      case "orderedList": {
        const List = b.type === "bulletList" ? "ul" : "ol";
        return (
          <List key={i} {...(b.type === "orderedList" && b.attrs?.start !== undefined ? { start: b.attrs.start } : {})}>
            {b.content.map((li, j) => (
              <li key={j}>{container(li.content)}</li>
            ))}
          </List>
        );
      }
      case "horizontalRule":
        return <hr key={i} className={s.rule} />;
      case "image":
        return <Figure key={i} node={b} />;
      case "table":
        return <Table key={i} node={b} />;
    }
  });
}
