import { describe, expect, it } from "vitest";
import { bestExcerpt, buildIndex, knownUrls, search, stem, tokenize } from "@/modules/assistant/search";
import { DOCS, index } from "../support/assistant-fixtures";

describe("tokenize / stem", () => {
  it("drops stopwords and stems plurals and -ing", () => {
    expect(tokenize("Do you build mobile apps for stores?")).toEqual(["mobile", "app", "store"]);
    expect(tokenize("Who is leading the design team?")).toEqual(["lead", "design", "team"]);
    expect(stem("building")).toBe("build");
    expect(stem("business")).toBe("business");
  });

  it("is safe on empty or symbol-only input", () => {
    expect(tokenize("")).toEqual([]);
    expect(tokenize("?!… ---")).toEqual([]);
  });
});

describe("search (BM25)", () => {
  const idx = index();

  it("ranks the page whose title matches above pages that only mention the term", () => {
    const hits = search(idx, "mobile apps");
    expect(hits[0].doc.url).toBe("/services/mobile");
    expect(hits.map((h) => h.doc.url)).toContain("/work/ledger"); // body mention, lower
    expect(hits[0].score).toBeGreaterThan(hits[1].score);
  });

  it("finds SaaS work and services for a SaaS question", () => {
    const urls = search(idx, "Show me SaaS work").map((h) => h.doc.url);
    expect(urls.slice(0, 2).sort()).toEqual(["/services/saas", "/work/ledger"]);
  });

  it("matches keywords (hiring → careers)", () => {
    expect(search(idx, "Are you hiring?")[0].doc.url).toBe("/careers/product-designer");
  });

  it("returns at most one hit per URL (FAQ and its page share /services)", () => {
    const urls = search(idx, "services timeline weeks", { limit: 10 }).map((h) => h.doc.url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("honours limit, minScore and kinds", () => {
    expect(search(idx, "saas billing app", { limit: 1 })).toHaveLength(1);
    expect(search(idx, "saas", { minScore: 99 })).toEqual([]);
    expect(search(idx, "saas", { kinds: ["project"] }).every((h) => h.doc.kind === "project")).toBe(true);
  });

  it("returns nothing for unrelated or empty questions", () => {
    expect(search(idx, "quantum chromodynamics lattice")).toEqual([]);
    expect(search(idx, "the and of")).toEqual([]);
    expect(search(buildIndex([]), "saas")).toEqual([]);
  });

  it("serialises to JSON and back without losing results", () => {
    const copy = JSON.parse(JSON.stringify(idx));
    expect(search(copy, "mobile").map((h) => h.doc.id)).toEqual(search(idx, "mobile").map((h) => h.doc.id));
  });
});

describe("bestExcerpt", () => {
  it("picks the sentence with the most query terms", () => {
    const doc = DOCS[2];
    expect(bestExcerpt(doc, tokenize("mobile scanner"))).toMatch(/mobile scanner app/);
  });

  it("clips long text on a word boundary with an ellipsis", () => {
    const long = { ...DOCS[0], summary: "", text: `${"word ".repeat(80)}end.` };
    const ex = bestExcerpt(long, ["word"], 50);
    expect(ex.length).toBeLessThanOrEqual(50);
    expect(ex.endsWith("…")).toBe(true);
  });
});

it("knownUrls lists every indexed page", () => {
  expect(knownUrls(index()).has("/work/ledger")).toBe(true);
});
