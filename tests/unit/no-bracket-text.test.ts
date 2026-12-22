import { describe, expect, it } from "vitest";
import { SECTION_DEFS, SYSTEM_PAGES, sectionDef } from "@/modules/site/sections/registry";

/**
 * "[Placeholder]" text never reaches shakilxvs.com. Bracket slots in section defaults are allowed
 * only in fields that render solely while labelled slots are on (never on production):
 * the About story's year label and the Careers "How we work" sample notes and sample-only card.
 */
const SLOT = /\[[A-Z][A-Za-z ]+\]/;
const GATED = new Set([
  "about.story.yearLabel",
  "careers.work.cards.2.sampleNote",
  "careers.work.cards.3.text",
]);

function bracketPaths(value: unknown, path: string, out: string[]) {
  if (typeof value === "string") {
    if (SLOT.test(value)) out.push(path);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => bracketPaths(v, `${path}.${i}`, out));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) bracketPaths(v, `${path}.${k}`, out);
  }
}

describe("no [placeholder] text on the live site", () => {
  it("keeps bracket slots out of every section default, except fields gated to previews", () => {
    const found: string[] = [];
    for (const d of SECTION_DEFS) bracketPaths(d.defaults, d.type, found);
    for (const page of SYSTEM_PAGES) {
      for (const sec of page.sections) {
        if (!sec.props) continue;
        const merged = { ...(sectionDef(sec.type)?.defaults as object), ...sec.props };
        bracketPaths(merged, sec.type, found);
      }
    }
    expect([...new Set(found)].filter((p) => !GATED.has(p))).toEqual([]);
  });
});
