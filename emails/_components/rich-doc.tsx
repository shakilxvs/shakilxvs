import { Column, Heading, Hr, Img, Link, Row, Section, Text } from "@react-email/components";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import type { PaletteColor, RichBlock, RichDoc, RichInline, RichMark, RichTable } from "../../src/lib/rich-text/schema";
import { brand, siteOrigin } from "./brand";

/**
 * A rich-text document (src/lib/rich-text) as email-safe markup: inline styles only, fixed hex
 * colours (no CSS variables), tables for lists and grids, the shared dark-mode classes. The
 * document is sanitized before it gets here; text is escaped by React.
 */

/** Theme palette in email: the light-theme values; the classes switch them in dark mode. */
export const EMAIL_PALETTE: Record<PaletteColor, { hex: string; className: string }> = {
  ink: { hex: brand.ink, className: "sx-ink" },
  ink2: { hex: brand.muted, className: "sx-muted" },
  accent: { hex: brand.violet, className: "sx-link" },
  ok: { hex: "#1F7A4D", className: "sx-ok" },
  warn: { hex: "#8A5200", className: "sx-warn" },
  danger: { hex: "#B3261E", className: "sx-danger" },
};

const textStyle: CSSProperties = { margin: "0 0 16px", color: brand.ink, fontSize: "16px", lineHeight: "26px" };
const linkStyle: CSSProperties = { color: brand.violet, textDecoration: "underline" };
const codeStyle: CSSProperties = { fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontSize: "13px" };

/** Email clients need absolute links: site paths get the site origin. */
const absolute = (href: string) => (href.startsWith("/") ? `${siteOrigin()}${href}` : href);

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
      return <code style={codeStyle}>{child}</code>;
    case "textStyle": {
      const c = EMAIL_PALETTE[m.attrs.color];
      return (
        <span className={c.className} style={{ color: c.hex }}>
          {child}
        </span>
      );
    }
    case "link":
      return (
        <Link href={absolute(m.attrs.href)} className="sx-link" style={linkStyle}>
          {child}
        </Link>
      );
  }
}

function inline(nodes: readonly RichInline[] | undefined): ReactNode {
  return (nodes ?? []).map((n, i) =>
    n.type === "hardBreak" ? <br key={i} /> : <Fragment key={i}>{(n.marks ?? []).reduceRight<ReactNode>((child, m) => mark(m, child), n.text)}</Fragment>,
  );
}

const align = (a?: "center" | "right"): CSSProperties => (a ? { textAlign: a } : {});

function Paragraphs({ blocks, style }: { blocks: readonly RichBlock[]; style?: CSSProperties }) {
  return <>{blocks.map((b, i) => block(b, i, style))}</>;
}

function List({ items, ordered, start = 1 }: { items: readonly { content: RichBlock[] }[]; ordered: boolean; start?: number }) {
  // Tables, not <ul>: Outlook and Gmail each indent lists differently.
  return (
    <Section style={{ margin: "0 0 16px" }}>
      {items.map((item, n) => (
        <Row key={n}>
          <Column style={{ width: "26px", verticalAlign: "top" }}>
            <Text className="sx-muted" style={{ ...textStyle, margin: "0 0 6px", color: brand.muted }}>
              {ordered ? `${start + n}.` : "•"}
            </Text>
          </Column>
          <Column style={{ verticalAlign: "top" }}>
            <Paragraphs blocks={item.content} style={{ margin: "0 0 6px" }} />
          </Column>
        </Row>
      ))}
    </Section>
  );
}

function Table({ node }: { node: RichTable }) {
  const cell: CSSProperties = { border: `1px solid ${brand.line}`, padding: "8px 10px", verticalAlign: "top", textAlign: "left" };
  return (
    <table role="presentation" cellPadding={0} cellSpacing={0} width="100%" style={{ borderCollapse: "collapse", margin: "0 0 16px" }}>
      <tbody>
        {node.content.map((row, r) => (
          <tr key={r}>
            {row.content.map((c, j) => {
              const Tag = c.type === "tableHeader" ? "th" : "td";
              return (
                <Tag key={j} className="sx-rule" colSpan={c.attrs?.colspan} rowSpan={c.attrs?.rowspan} style={{ ...cell, ...(Tag === "th" ? { fontWeight: 600 } : {}) }}>
                  <Paragraphs blocks={c.content} style={{ margin: 0, fontSize: "14px", lineHeight: "21px" }} />
                </Tag>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function block(b: RichBlock, key: number, extra?: CSSProperties): ReactNode {
  switch (b.type) {
    case "paragraph":
      return b.content?.length ? (
        <Text key={key} className="sx-ink" style={{ ...textStyle, ...extra, ...align(b.attrs?.textAlign) }}>
          {inline(b.content)}
        </Text>
      ) : null;
    case "heading": {
      const size = { 2: "19px", 3: "17px", 4: "15px" }[b.attrs.level];
      return b.content?.length ? (
        <Heading
          key={key}
          as={`h${b.attrs.level}` as "h2" | "h3" | "h4"}
          className="sx-ink"
          style={{ margin: "8px 0 10px", color: brand.ink, fontSize: size, lineHeight: "26px", fontWeight: 700, ...align(b.attrs.textAlign) }}
        >
          {inline(b.content)}
        </Heading>
      ) : null;
    }
    case "blockquote":
      return (
        <Section key={key} className="sx-rule" style={{ borderLeft: `2px solid ${brand.line}`, padding: "0 0 0 14px", margin: "0 0 16px" }}>
          <Paragraphs blocks={b.content} style={{ margin: "0 0 8px" }} />
        </Section>
      );
    case "bulletList":
      return <List key={key} items={b.content} ordered={false} />;
    case "orderedList":
      return <List key={key} items={b.content} ordered start={b.attrs?.start ?? 1} />;
    case "horizontalRule":
      return <Hr key={key} className="sx-rule" style={{ border: "none", borderTop: `1px solid ${brand.line}`, margin: "12px 0 24px" }} />;
    case "image": {
      const { src, alt, width } = b.attrs;
      const px = Math.min(528, width ?? 528);
      return (
        <Section key={key} style={{ margin: "4px 0 20px" }}>
          <Img
            src={src.replace("/image/upload/", `/image/upload/f_auto,q_auto,w_${px * 2},c_limit/`)}
            alt={alt}
            width={String(px)}
            style={{ display: "block", width: "100%", maxWidth: `${px}px`, height: "auto", borderRadius: "10px", border: 0 }}
          />
        </Section>
      );
    }
    case "table":
      return <Table key={key} node={b} />;
  }
}

export function RichDocEmail({ doc }: { doc: RichDoc }) {
  return <Paragraphs blocks={doc.content} />;
}
