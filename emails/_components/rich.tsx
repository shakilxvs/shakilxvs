import { Button, Column, Heading, Hr, Img, Link, Row, Section, Text } from "@react-email/components";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import type { Align, Block, Run } from "../../src/modules/email/rich";
import { brand } from "./brand";

/**
 * Renders the editor's blocks (src/modules/email/rich.ts) as email-safe markup: inline styles,
 * tables for pictures and buttons, the shared dark-mode classes. Nothing here reads raw HTML.
 */

const textStyle: CSSProperties = { margin: "0 0 16px", color: brand.ink, fontSize: "16px", lineHeight: "26px" };
const linkStyle: CSSProperties = { color: brand.violet, textDecoration: "underline" };

function runs(rs: Run[]): ReactNode {
  return rs.map((r, i) => {
    if (r.v === "\n") return <br key={i} />;
    let node: ReactNode = r.v;
    if (r.b) node = <strong>{node}</strong>;
    if (r.i) node = <em>{node}</em>;
    if (r.u) node = <u>{node}</u>;
    if (r.href)
      node = (
        <Link href={r.href} className="sx-link" style={linkStyle}>
          {node}
        </Link>
      );
    return <Fragment key={i}>{node}</Fragment>;
  });
}

const alignOf = (a?: Align): CSSProperties => (a && a !== "left" ? { textAlign: a } : {});

function ListBlock({ items, ordered }: { items: Run[][]; ordered: boolean }) {
  // Tables, not <ul>: Outlook and Gmail each indent lists differently.
  return (
    <Section style={{ margin: "0 0 16px" }}>
      {items.map((item, n) => (
        <Row key={n}>
          <Column style={{ width: "26px", verticalAlign: "top" }}>
            <Text className="sx-muted" style={{ ...textStyle, margin: "0 0 6px", color: brand.muted }}>
              {ordered ? `${n + 1}.` : "•"}
            </Text>
          </Column>
          <Column style={{ verticalAlign: "top" }}>
            <Text className="sx-ink" style={{ ...textStyle, margin: "0 0 6px" }}>
              {runs(item)}
            </Text>
          </Column>
        </Row>
      ))}
    </Section>
  );
}

export function RichBody({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, n) => {
        switch (b.t) {
          case "p":
            return (
              <Text key={n} className="sx-ink" style={{ ...textStyle, ...alignOf(b.align) }}>
                {runs(b.runs)}
              </Text>
            );
          case "h2":
            return (
              <Heading key={n} as="h2" className="sx-ink" style={{ ...textStyle, ...alignOf(b.align), margin: "8px 0 12px", fontSize: "21px", lineHeight: "28px", fontWeight: 700, letterSpacing: "-0.01em" }}>
                {runs(b.runs)}
              </Heading>
            );
          case "h3":
            return (
              <Heading key={n} as="h3" className="sx-ink" style={{ ...textStyle, ...alignOf(b.align), margin: "4px 0 10px", fontSize: "17px", lineHeight: "24px", fontWeight: 700 }}>
                {runs(b.runs)}
              </Heading>
            );
          case "quote":
            return (
              <Section key={n} className="sx-rule" style={{ borderLeft: `2px solid ${brand.line}`, padding: "0 0 0 14px", margin: "0 0 16px" }}>
                <Text className="sx-ink" style={{ ...textStyle, margin: 0, fontStyle: "italic" }}>
                  {runs(b.runs)}
                </Text>
              </Section>
            );
          case "ul":
          case "ol":
            return <ListBlock key={n} items={b.items} ordered={b.t === "ol"} />;
          case "hr":
            return <Hr key={n} className="sx-rule" style={{ border: "none", borderTop: `1px solid ${brand.line}`, margin: "12px 0 24px" }} />;
          case "button":
            return (
              <Section key={n} style={{ margin: "4px 0 22px", textAlign: b.align }}>
                <Button
                  href={b.href}
                  className="sx-btn"
                  style={{
                    backgroundColor: brand.violet,
                    color: brand.white,
                    borderRadius: "6px",
                    padding: "12px 22px",
                    fontSize: "15px",
                    fontWeight: 600,
                    textDecoration: "none",
                    display: "inline-block",
                  }}
                >
                  {b.label}
                </Button>
              </Section>
            );
          case "image": {
            const px = Math.round((528 * b.width) / 100);
            const img = (
              <Img
                src={b.src}
                alt={b.alt}
                width={String(px)}
                style={{ display: "inline-block", width: "100%", maxWidth: `${px}px`, height: "auto", borderRadius: "10px", border: 0 }}
              />
            );
            return (
              <Section key={n} style={{ margin: "4px 0 20px", textAlign: b.align }}>
                {b.href ? (
                  <Link href={b.href} data-skip-in-text="true">
                    {img}
                  </Link>
                ) : (
                  img
                )}
              </Section>
            );
          }
        }
      })}
    </>
  );
}
