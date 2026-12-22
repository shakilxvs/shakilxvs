import { Heading, Link, Section, Text } from "@react-email/components";
import { Fragment } from "react";
import { markdownToBlocks, parseInline } from "../../src/lib/markdown";
import { parseRichDoc } from "../../src/lib/rich-text/sanitize";
import { brand } from "./brand";
import { RichDocEmail } from "./rich-doc";

/**
 * A CMS long-text value as email elements: a rich-text document (re-sanitized, rendered by
 * RichDocEmail) or the legacy markdown subset (src/lib/markdown.ts). Text is always escaped by
 * React; links are limited to http(s), mailto and site paths by parseInline/safeHref.
 */
export function Markdown({ source }: { source: string }) {
  const doc = parseRichDoc(source);
  if (doc) return <RichDocEmail doc={doc} />;
  return (
    <>
      {markdownToBlocks(source).map((b, i) => {
        if (b.type === "ul" || b.type === "ol") {
          const Tag = b.type;
          return (
            <Tag key={i} className="sx-ink" style={{ margin: "0 0 16px", paddingLeft: "22px", color: brand.ink, fontSize: "16px", lineHeight: "26px" }}>
              {b.items.map((item, j) => (
                <li key={j} style={{ margin: "0 0 4px" }}>
                  <Inline text={item} />
                </li>
              ))}
            </Tag>
          );
        }
        if (b.type === "h2" || b.type === "h3") {
          return (
            <Heading
              key={i}
              as={b.type}
              className="sx-ink"
              style={{ margin: "8px 0 10px", color: brand.ink, fontSize: b.type === "h2" ? "18px" : "16px", lineHeight: "26px", fontWeight: 600 }}
            >
              <Inline text={b.text} />
            </Heading>
          );
        }
        if (b.type !== "p" && b.type !== "blockquote") return null;
        if (b.type === "blockquote") {
          return (
            <Section key={i} className="sx-rule" style={{ borderLeft: `2px solid ${brand.line}`, padding: "0 0 0 14px", margin: "0 0 16px" }}>
              <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "16px", lineHeight: "26px" }}>
                <Inline text={b.text} />
              </Text>
            </Section>
          );
        }
        return (
          <Text key={i} className="sx-ink" style={{ margin: "0 0 16px", color: brand.ink, fontSize: "16px", lineHeight: "26px" }}>
            <Inline text={b.text} />
          </Text>
        );
      })}
    </>
  );
}

function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((p, i) => {
        switch (p.kind) {
          case "strong":
            return <strong key={i}>{p.text}</strong>;
          case "em":
            return <em key={i}>{p.text}</em>;
          case "code":
            return (
              <code key={i} style={{ fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontSize: "13px" }}>
                {p.text}
              </code>
            );
          case "link":
            return (
              <Link key={i} href={p.href} className="sx-link" style={{ color: brand.violet, textDecoration: "underline" }}>
                {p.text}
              </Link>
            );
          default:
            return <Fragment key={i}>{p.text}</Fragment>;
        }
      })}
    </>
  );
}
