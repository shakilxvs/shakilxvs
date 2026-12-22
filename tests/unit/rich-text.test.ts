import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown as EmailMarkdown } from "../../emails/_components/markdown";
import { RichContent } from "@/components/ui/rich-content";
import { CLOUD_BASE } from "@/lib/cloudinary-cloud";
import {
  RICH_LIMITS,
  contentToPlainText,
  isRichDoc,
  linkFromInput,
  markdownToDoc,
  normalizeRichText,
  parseRichDoc,
  richHref,
  richImageSrc,
  richTextLength,
  sanitizeDoc,
  serializeDoc,
  toDoc,
  type RichDoc,
} from "@/lib/rich-text";
import { richText } from "@/modules/admin/form-data";
import { POSTS } from "@/modules/blog/content";
import { PROJECTS } from "@/modules/projects/content";
import { SAMPLE_PRODUCTS } from "@/modules/shop/seed";

const html = (value: string) => renderToStaticMarkup(createElement(RichContent, { value }));
const email = (source: string) => renderToStaticMarkup(createElement(EmailMarkdown, { source }));
const docOf = (...content: unknown[]) => ({ type: "doc", content });
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const t = (text: string, marks?: unknown[]) => (marks ? { type: "text", text, marks } : { type: "text", text });

const SAMPLES: Record<string, string> = {
  paragraphs: "First paragraph.\n\nSecond paragraph,\nwrapped on two lines.",
  inline: "Some **bold**, some *italic*, `code` and a [link](https://example.com/a?b=1) plus a [page](/work) and [mail](mailto:hey@example.com).",
  headings: "## What we did\n\nA short intro.\n\n### Details\n\nMore words.",
  lists: "- one\n- **two**\n- three [x](/x)\n\n1. first\n2. second",
  quote: "> A quoted line with *style*.",
  unsafe: "A [bad link](javascript:alert(1)) and a [protocol-relative](//evil.com) one, <script>alert(1)</script> as text.",
  mixed: "## Title\n\nIntro with **bold** text.\n\n- a\n- b\n\n> quote\n\nEnd.",
};

describe("markdown → document (lossless lazy migration)", () => {
  const corpus: [string, string][] = [
    ...Object.entries(SAMPLES),
    ...POSTS.map((post): [string, string] => [`post ${post.slug}`, post.body]),
    ...PROJECTS.map((project): [string, string] => [`project ${project.slug}`, project.body]),
    ...SAMPLE_PRODUCTS.map((product): [string, string] => [`product ${product.slug}`, product.description]),
  ];

  it.each(corpus)("%s renders the same HTML as a document", (_name, md) => {
    const doc = markdownToDoc(md);
    expect(html(JSON.stringify(doc))).toBe(html(md));
  });

  it.each(corpus)("%s keeps the same plain text as a document", (_name, md) => {
    expect(contentToPlainText(JSON.stringify(markdownToDoc(md)))).toBe(contentToPlainText(md));
  });

  it("covers real seed content", () => {
    expect(POSTS.length).toBeGreaterThan(0);
    expect(PROJECTS.some((x) => x.body.includes("\n\n"))).toBe(true);
    expect(SAMPLE_PRODUCTS.some((x) => x.description.includes("- "))).toBe(true);
  });

  it("maps the markdown subset to nodes and marks", () => {
    expect(markdownToDoc("## Hi\n\n- **a**\n\n> q\n\n[x](/x)")).toEqual(
      docOf(
        { type: "heading", attrs: { level: 2 }, content: [t("Hi")] },
        { type: "bulletList", content: [{ type: "listItem", content: [p(t("a", [{ type: "bold" }]))] }] },
        { type: "blockquote", content: [p(t("q"))] },
        p(t("x", [{ type: "link", attrs: { href: "/x" } }])),
      ),
    );
  });

  it("detects the stored format", () => {
    expect(isRichDoc("Just *markdown*.")).toBe(false);
    expect(isRichDoc("{not json")).toBe(false);
    expect(isRichDoc('{"type":"paragraph"}')).toBe(false);
    expect(isRichDoc(JSON.stringify(markdownToDoc("x")))).toBe(true);
    expect(parseRichDoc("## heading")).toBeNull();
    expect(toDoc("")).toEqual({ type: "doc", content: [] });
    expect(serializeDoc(toDoc("   "))).toBe("");
    expect(normalizeRichText("Hello")).toBe(JSON.stringify(docOf(p(t("Hello")))));
  });
});

describe("rich-text sanitizer", () => {
  const clean = (...content: unknown[]) => sanitizeDoc(docOf(...content));

  it("drops unknown nodes but keeps their words, and never emits markup", () => {
    const doc = clean({ type: "script", content: [t("alert(1)")] }, { type: "iframe", attrs: { src: "https://evil.com" } }, p(t("<script>alert(1)</script>")));
    expect(doc).toEqual(docOf(p(t("alert(1)")), p(t("<script>alert(1)</script>"))));
    const out = html(JSON.stringify(doc));
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<iframe");
    expect(out).toContain("&lt;script&gt;");
  });

  it("refuses unsafe links but keeps the text", () => {
    for (const href of ["javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,x", "//evil.com", "/\\evil.com", "java\tscript:alert(1)", "vbscript:x", "", 42]) {
      expect(clean(p(t("x", [{ type: "link", attrs: { href } }])))).toEqual(docOf(p(t("x"))));
    }
    expect(clean(p(t("x", [{ type: "link", attrs: { href: "https://a.dev", target: "_self", onclick: "x" } }])))).toEqual(
      docOf(p(t("x", [{ type: "link", attrs: { href: "https://a.dev" } }]))),
    );
    expect(richHref(" /work ")).toBe("/work");
    expect(richHref("mailto:hey@example.com")).toBe("mailto:hey@example.com");
  });

  it("turns typed link text into a safe address, or nothing", () => {
    expect(linkFromInput("example.com/a")).toBe("https://example.com/a");
    expect(linkFromInput("hey@example.com")).toBe("mailto:hey@example.com");
    expect(linkFromInput("/contact")).toBe("/contact");
    expect(linkFromInput("javascript:alert(1)")).toBeNull();
    expect(linkFromInput("not a link")).toBeNull();
  });

  it("keeps only this site's Cloudinary images, canonical and without transformations", () => {
    const ours = `${CLOUD_BASE}/v17/blog/cover.jpg`;
    expect(richImageSrc(ours)).toBe(ours);
    expect(richImageSrc(`${CLOUD_BASE}/f_auto,q_auto/w_800/v17/blog/cover.jpg`)).toBe(ours);
    expect(richImageSrc("v17/blog/cover.jpg")).toBe(ours);
    for (const src of [
      "https://evil.com/x.png",
      "https://res.cloudinary.com/someone-else/image/upload/v1/x.png",
      `${CLOUD_BASE.replace("https:", "http:")}/v1/x.png`,
      `${CLOUD_BASE}/v1/../x.png`,
      `${CLOUD_BASE}/v1/x.png"onerror="alert(1)`,
      "data:image/png;base64,AAAA",
      "javascript:alert(1)",
    ]) {
      expect(richImageSrc(src)).toBeNull();
    }
    const doc = clean({ type: "image", attrs: { src: "https://evil.com/x.png", alt: "x" } }, { type: "image", attrs: { src: ours, alt: "  A  cover ", width: "1600", height: 900, title: "t", style: "x" } });
    expect(doc).toEqual(docOf({ type: "image", attrs: { src: ours, alt: "A cover", width: 1600, height: 900 } }));
  });

  it("keeps only palette colours and supported alignment, heading levels and attributes", () => {
    for (const color of ["red", "#f00", "var(--accent)", "accent;background:url(x)", null]) {
      expect(clean(p(t("x", [{ type: "textStyle", attrs: { color } }])))).toEqual(docOf(p(t("x"))));
    }
    expect(clean(p(t("x", [{ type: "textStyle", attrs: { color: "accent", fontSize: "40px" } }])))).toEqual(
      docOf(p(t("x", [{ type: "textStyle", attrs: { color: "accent" } }]))),
    );
    expect(clean({ type: "paragraph", attrs: { textAlign: "justify", class: "x", style: "color:red" }, content: [t("a")] })).toEqual(docOf(p(t("a"))));
    expect(clean({ type: "paragraph", attrs: { textAlign: "left" }, content: [t("a")] })).toEqual(docOf(p(t("a"))));
    expect(clean({ type: "paragraph", attrs: { textAlign: "center" }, content: [t("a")] })).toEqual(docOf({ type: "paragraph", attrs: { textAlign: "center" }, content: [t("a")] }));
    expect(clean({ type: "heading", attrs: { level: 1 }, content: [t("a")] }, { type: "heading", attrs: { level: 6, id: "x" }, content: [t("b")] })).toEqual(
      docOf({ type: "heading", attrs: { level: 2 }, content: [t("a")] }, { type: "heading", attrs: { level: 4 }, content: [t("b")] }),
    );
  });

  it("orders marks, merges runs and lets inline code stand alone", () => {
    expect(clean(p(t("a", [{ type: "italic" }, { type: "bold" }, { type: "bold" }, { type: "unknown" }]), t("b", [{ type: "bold" }, { type: "italic" }])))).toEqual(
      docOf(p(t("ab", [{ type: "bold" }, { type: "italic" }]))),
    );
    expect(clean(p(t("c", [{ type: "bold" }, { type: "code" }])))).toEqual(docOf(p(t("c", [{ type: "code" }]))));
  });

  it("repairs structure: stray text, list items, tables, nesting", () => {
    expect(clean(t("loose"), { type: "bulletList", content: [{ type: "listItem", content: [{ type: "heading", attrs: { level: 2 }, content: [t("h")] }] }, p(t("bare"))] })).toEqual(
      docOf(p(t("loose")), {
        type: "bulletList",
        content: [
          { type: "listItem", content: [p(t("h"))] },
          { type: "listItem", content: [p(t("bare"))] },
        ],
      }),
    );
    const table = clean({
      type: "table",
      attrs: { style: "x" },
      content: [
        {
          type: "tableRow",
          content: [
            { type: "tableHeader", attrs: { colspan: 2, rowspan: 1, colwidth: [100] }, content: [p(t("H"))] },
            { type: "tableCell", content: [{ type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [p(t("nested"))] }] }] }] },
          ],
        },
        { type: "tableRow", content: [] },
      ],
    });
    expect(table).toEqual(
      docOf({
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              { type: "tableHeader", attrs: { colspan: 2 }, content: [p(t("H"))] },
              { type: "tableCell", content: [p(t("nested"))] },
            ],
          },
        ],
      }),
    );
    let deep: unknown = p(t("deep words"));
    for (let i = 0; i < 40; i++) deep = { type: "blockquote", content: [deep] };
    const flat = clean(deep);
    expect(JSON.stringify(flat)).toContain("deep words");
    expect(JSON.stringify(flat).split("blockquote").length - 1).toBeLessThanOrEqual(RICH_LIMITS.maxDepth);
  });

  it("refuses oversized or broken input", () => {
    expect(parseRichDoc(`{"type":"doc","content":[${'{"type":"paragraph"},'.repeat(80_000)}{}]}`)).toBeNull();
    expect(parseRichDoc('{"type":"doc", nope')).toBeNull();
    expect(sanitizeDoc(null)).toEqual({ type: "doc", content: [] });
    expect(sanitizeDoc({ type: "doc", content: "x" })).toEqual({ type: "doc", content: [] });
    expect(clean(p(), p(t("x")), p())).toEqual(docOf(p(t("x"))));
  });

  it("counts characters like the editor does", () => {
    const doc = sanitizeDoc(docOf(p(t("abc"), { type: "hardBreak" }, t("de")), { type: "horizontalRule" }));
    expect(richTextLength(doc)).toBe(7);
  });
});

describe("richText form field", () => {
  const field = richText("the body", 20);

  it("stores markdown or a document as the sanitized document", () => {
    expect(field.parse("**Hi**")).toBe(JSON.stringify(docOf(p(t("Hi", [{ type: "bold" }])))));
    const posted = JSON.stringify(docOf({ type: "paragraph", attrs: { textAlign: null, onclick: "x" }, content: [t("ok", [{ type: "link", attrs: { href: "javascript:x" } }])] }));
    expect(field.parse(posted)).toBe(JSON.stringify(docOf(p(t("ok")))));
    expect(field.parse("")).toBe("");
    expect(field.parse(null)).toBe("");
    expect(field.parse(JSON.stringify(docOf(p())))).toBe("");
  });

  it("enforces the length and required rules", () => {
    expect(field.safeParse("x".repeat(21)).success).toBe(false);
    expect(field.safeParse("x".repeat(20)).success).toBe(true);
    expect(richText("a message", 100, { required: true }).safeParse("").success).toBe(false);
    expect(richText("a message", 100, { required: true }).safeParse(JSON.stringify(docOf(p()))).success).toBe(false);
  });
});

describe("public rendering of documents", () => {
  const value = (doc: unknown) => JSON.stringify(doc);

  it("renders colours as theme variables, alignment, images and accessible tables", () => {
    const out = html(
      value(
        docOf(
          { type: "paragraph", attrs: { textAlign: "center" }, content: [t("hi", [{ type: "textStyle", attrs: { color: "accent" } }, { type: "underline" }])] },
          { type: "image", attrs: { src: `${CLOUD_BASE}/v1/a/b.png`, alt: "A chart", width: 1200, height: 800 } },
          {
            type: "table",
            content: [
              { type: "tableRow", content: [{ type: "tableHeader", content: [p(t("Plan"))] }, { type: "tableHeader", content: [p(t("Price"))] }] },
              { type: "tableRow", content: [{ type: "tableCell", content: [p(t("Basic"))] }, { type: "tableCell", content: [p(t("$10"))] }] },
            ],
          },
          { type: "horizontalRule" },
        ),
      ),
    );
    expect(out).toContain('style="text-align:center"');
    expect(out).toContain('style="color:var(--accent)"');
    expect(out).toContain("<u>hi</u>");
    expect(out).toContain('alt="A chart"');
    expect(out).toContain(`${CLOUD_BASE}/`);
    expect(out).toContain("<thead>");
    expect(out).toContain('<th scope="col">Plan</th>');
    expect(out).toContain('<td>Basic</td>');
    expect(out).toContain("<hr");
  });

  it("opens outside links in a new tab without leaking the opener", () => {
    const out = html(value(docOf(p(t("a", [{ type: "link", attrs: { href: "https://a.dev" } }]), t(" "), t("b", [{ type: "link", attrs: { href: "/b" } }])))));
    expect(out).toContain('<a href="https://a.dev" rel="noopener noreferrer" target="_blank">a</a>');
    expect(out).toContain('<a href="/b">b</a>');
  });

  it("re-sanitizes stored documents when rendering", () => {
    const out = html(value(docOf(p(t("x", [{ type: "link", attrs: { href: "javascript:alert(1)" } }])), { type: "image", attrs: { src: "https://evil.com/x.png" } })));
    expect(out).toBe("<p>x</p>");
  });
});

describe("email rendering of documents", () => {
  const doc: RichDoc = sanitizeDoc(
    docOf(
      { type: "heading", attrs: { level: 2 }, content: [t("News")] },
      p(t("See "), t("our work", [{ type: "link", attrs: { href: "/work" } }]), t(" and "), t("this", [{ type: "textStyle", attrs: { color: "accent" } }])),
      { type: "bulletList", content: [{ type: "listItem", content: [p(t("one"))] }] },
      { type: "image", attrs: { src: `${CLOUD_BASE}/v1/a/b.png`, alt: "Pic", width: 1200, height: 600 } },
      { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [p(t("cell"))] }] }] },
    ),
  );

  it("uses inline styles, fixed colours and absolute links", () => {
    const out = email(JSON.stringify(doc));
    expect(out).not.toContain("var(--");
    expect(out).toContain("News");
    expect(out).toMatch(/href="https:\/\/[^"]+\/work"/);
    expect(out).toMatch(/color:#[0-9A-Fa-f]{6}/);
    expect(out).toContain("sx-link");
    expect(out).toContain("one");
    expect(out).toContain('alt="Pic"');
    expect(out).toContain("cell");
    expect(out).not.toContain("<script");
  });

  it("still renders legacy markdown broadcasts", () => {
    const out = email("We shipped **something**.");
    expect(out).toContain("<strong>something</strong>");
  });
});
