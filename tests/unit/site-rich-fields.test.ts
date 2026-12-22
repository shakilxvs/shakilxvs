import { describe, expect, it } from "vitest";
import { parseProps, type Field } from "@/modules/site/fields";

const FIELDS: readonly Field[] = [{ key: "body", label: "Text", kind: "markdown", max: 50 }];

const doc = (content: unknown[]) => JSON.stringify({ type: "doc", content });
const para = (text: string, marks?: unknown[]) => ({ type: "paragraph", content: [{ type: "text", text, ...(marks ? { marks } : {}) }] });

describe("rich-text page-block fields", () => {
  it("keeps older markdown as it is", () => {
    const r = parseProps(FIELDS, { body: "" }, { body: "## Hi\n\nSome **bold** text." });
    expect(r).toEqual({ ok: true, value: { body: "## Hi\n\nSome **bold** text." } });
  });

  it("rebuilds editor documents through the sanitizer", () => {
    const evil = doc([para("Click", [{ type: "link", attrs: { href: "javascript:alert(1)" } }]), { type: "script", content: [] }]);
    const r = parseProps<{ body: string }>(FIELDS, { body: "" }, { body: evil });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.body).not.toContain("javascript");
    expect(r.value.body).not.toContain("script");
    expect(JSON.parse(r.value.body).content[0].content[0].text).toBe("Click");
  });

  it("counts a document's characters, not its JSON, against the limit", () => {
    // Short text in a long JSON wrapper passes; too much text fails either way.
    const ok = parseProps(FIELDS, { body: "" }, { body: doc([para("Short text", [{ type: "bold" }])]) });
    expect(ok.ok).toBe(true);
    const long = parseProps(FIELDS, { body: "" }, { body: doc([para("x".repeat(60))]) });
    expect(long.ok).toBe(false);
    const longMd = parseProps(FIELDS, { body: "" }, { body: "x".repeat(60) });
    expect(longMd.ok).toBe(false);
  });
});
