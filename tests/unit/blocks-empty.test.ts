import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderers } from "@/modules/site/sections/blocks.render";
import type { SectionCtx } from "@/modules/site/sections/types";

// A library block added with its defaults and never filled in must not show an orphan
// heading over blank space on the public page (QA-PUBLIC).
const ctx: SectionCtx = { pageSlug: "qa", index: 0, id: (b) => b, draft: false };
const html = (type: string, props: Record<string, unknown>) =>
  renderToStaticMarkup(createElement(renderers[type] as never, { props, ctx } as never));

describe("empty library blocks", () => {
  it.each([
    ["gallery", { title: "Gallery", images: [], columns: 3 }],
    ["faq", { title: "Questions", items: [] }],
    ["stats", { title: "Figures", items: [] }],
    ["testimonials", { title: "What clients say", items: [] }],
    ["image_text", { title: "Heading", body: "", image: null, side: "left", action: { label: "", href: "" } }],
  ])("%s renders nothing when empty", (type, props) => {
    expect(html(type, props)).not.toContain("<section");
  });

  it("still renders a filled FAQ, and text beside no image in one column", () => {
    expect(html("faq", { title: "Questions", items: [{ q: "Why?", a: "Because." }] })).toContain("Why?");
    const one = html("image_text", { title: "Heading", body: "Some words.", image: null, side: "left", action: { label: "", href: "" } });
    expect(one).toContain("Some words.");
    expect(one).not.toContain(`class="w cms-split"`);
  });
});
