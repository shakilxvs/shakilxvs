import { describe, expect, it } from "vitest";
import { blocksToMarkdown, markdownToBlocks, parseInline, readingMinutes, safeHref, slugify, stripInline } from "@/lib/markdown";

describe("markdownToBlocks", () => {
  it("parses headings, lists, quotes and paragraphs", () => {
    const md = "# Title\n\nFirst line\nsame para\n\n## Sub\n- one\n- two\n  more\n\n1. a\n2. b\n\n> quoted\n> text\n\n### Small";
    expect(markdownToBlocks(md)).toEqual([
      { type: "h2", text: "Title" },
      { type: "p", text: "First line same para" },
      { type: "h2", text: "Sub" },
      { type: "ul", items: ["one", "two more"] },
      { type: "ol", items: ["a", "b"] },
      { type: "blockquote", text: "quoted text" },
      { type: "h3", text: "Small" },
    ]);
  });

  it("round-trips through blocksToMarkdown", () => {
    const blocks = markdownToBlocks("## A\n\nPara **bold**.\n\n- x\n- y\n\n> q");
    expect(markdownToBlocks(blocksToMarkdown(blocks))).toEqual(blocks);
  });

  it("keeps raw HTML as text (it is never injected)", () => {
    expect(markdownToBlocks("<script>alert(1)</script>")).toEqual([{ type: "p", text: "<script>alert(1)</script>" }]);
  });
});

describe("inline", () => {
  it("parses bold, italic, code and safe links", () => {
    expect(parseInline("a **b** *c* `d` [e](https://x.dev)")).toEqual([
      { kind: "text", text: "a " },
      { kind: "strong", text: "b" },
      { kind: "text", text: " " },
      { kind: "em", text: "c" },
      { kind: "text", text: " " },
      { kind: "code", text: "d" },
      { kind: "text", text: " " },
      { kind: "link", text: "e", href: "https://x.dev" },
    ]);
  });

  it("refuses javascript: and protocol-relative links", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
    expect(safeHref("/\\evil.example")).toBeNull();
    expect(safeHref("/\t/evil.example")).toBeNull();
    expect(safeHref("https://example.com/a b")).toBeNull();
    expect(safeHref("/work")).toBe("/work");
    expect(safeHref("mailto:hi@example.com")).toBe("mailto:hi@example.com");
    expect(parseInline("[x](javascript:alert(1))").every((p) => p.kind === "text")).toBe(true);
  });

  it("strips marks for plain text", () => {
    expect(stripInline("**Bold** and [link](https://a.b)")).toBe("Bold and link");
  });
});

describe("helpers", () => {
  it("slugifies", () => {
    expect(slugify("  Brand & Identity — Café ")).toBe("brand-and-identity-cafe");
    expect(slugify("x".repeat(100))).toHaveLength(80);
  });
  it("estimates reading time", () => {
    expect(readingMinutes("word ".repeat(440))).toBe(2);
    expect(readingMinutes("")).toBe(1);
  });
});
