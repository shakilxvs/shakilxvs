import { describe, expect, it } from "vitest";
import type { PageSnapshot } from "@/lib/db/schema";
import { COALESCE_MS, HISTORY_LIMIT, initHistory, moveItem, record, redo, undo } from "@/components/site-editor/history";
import { AREAS, areaValue, changedAreas, fingerprint, themeComplete, withArea, type Doc } from "@/components/site-editor/model";
import { isEditorMessage } from "@/components/site-editor/protocol";
import { cleanStrings, overlay, parseDraft, withDrafts } from "@/modules/site/drafts";
import { DEFAULT_NAV, editableGlobal, GLOBAL_KEYS, resolveGlobal } from "@/modules/site/globals";
import { DEFAULT_THEME, PALETTE_KEYS, themeCss, themeCssFull } from "@/modules/site/theme";

describe("editor history", () => {
  it("records, undoes and redoes", () => {
    let h = initHistory(1);
    h = record(h, 2, null, 0);
    h = record(h, 3, null, 10);
    expect(h).toMatchObject({ past: [1, 2], present: 3, future: [] });
    h = undo(h);
    expect(h).toMatchObject({ past: [1], present: 2, future: [3] });
    h = undo(undo(h));
    expect(h.present).toBe(1);
    expect(undo(h)).toBe(h);
    h = redo(h);
    expect(h).toMatchObject({ present: 2, future: [3] });
    // A new edit after an undo drops the redo branch.
    h = record(h, 9, null, 20);
    expect(h).toMatchObject({ past: [1, 2], present: 9, future: [] });
    expect(redo(h)).toBe(h);
  });

  it("makes typing in one field one step until the owner pauses", () => {
    let h = initHistory("");
    h = record(h, "H", "sec:a.heading", 0);
    h = record(h, "He", "sec:a.heading", 300);
    h = record(h, "Hel", "sec:a.heading", 600);
    expect(h.past).toEqual([""]);
    h = record(h, "Hell", "sec:a.heading", 600 + COALESCE_MS + 1);
    expect(h.past).toEqual(["", "Hel"]);
    h = record(h, "Hello", "sec:b.heading", 600 + COALESCE_MS + 2);
    expect(h.past).toEqual(["", "Hel", "Hell"]);
    expect(undo(h).present).toBe("Hell");
  });

  it("ignores a change to the same value and keeps at most the limit", () => {
    const h0 = initHistory({ a: 1 });
    expect(record(h0, h0.present, null)).toBe(h0);
    let h = initHistory(0);
    for (let i = 1; i <= HISTORY_LIMIT + 20; i++) h = record(h, i, null, i * 10_000);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.present).toBe(HISTORY_LIMIT + 20);
  });

  it("moves list items for drag and drop", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(moveItem(["a", "b"], 0, 5)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});

const page: PageSnapshot = {
  title: "Home",
  seo: { title: "", description: "", image: null, noindex: false },
  sections: [{ id: "s1", type: "rich_text", props: { body: "Hi" }, visible: true }],
};
const doc = (): Doc => ({
  page,
  site: Object.fromEntries(GLOBAL_KEYS.map((k) => [k, editableGlobal(k, null)])) as Doc["site"],
  theme: DEFAULT_THEME,
  strings: {},
});

describe("editor document model", () => {
  it("knows which areas changed since the last save", () => {
    const d = doc();
    const saved = Object.fromEntries(AREAS.map((a) => [a, fingerprint(areaValue(d, a))]));
    expect(changedAreas(d, saved)).toEqual([]);
    const d2 = withArea(withArea(d, "nav", { ...d.site.nav, cta: { label: "Talk", href: "/contact" } }), "strings", { "nav.menu_open": "Menu" });
    expect(changedAreas(d2, saved)).toEqual(["nav", "strings"]);
    expect(areaValue(d2, "page")).toBe(page);
    expect(withArea(d, "page", { ...page, title: "New" }).page.title).toBe("New");
  });

  it("holds back a theme with a half-typed colour", () => {
    expect(themeComplete(DEFAULT_THEME)).toBe(true);
    expect(themeComplete({ ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, accent: "#5b4" } })).toBe(false);
  });

  it("accepts only editor-shaped messages", () => {
    expect(isEditorMessage({ sx: "refresh" })).toBe(true);
    expect(isEditorMessage({ type: "refresh" })).toBe(false);
    expect(isEditorMessage("refresh")).toBe(false);
    expect(isEditorMessage(null)).toBe(false);
  });
});

describe("site drafts", () => {
  it("checks a global with the same rules as before and stores the live shape", () => {
    const nav = editableGlobal("nav", null);
    expect(parseDraft("nav", nav)).toEqual({ ok: true, value: resolveGlobal("nav", null) });
    const bad = parseDraft("nav", { ...nav, cta: { label: "Go", href: "javascript:alert(1)" } });
    expect(bad.ok).toBe(false);
    const errors = parseDraft("errorPages", editableGlobal("errorPages", null));
    expect(errors.ok && (errors.value as { notFound: unknown }).notFound).toBeTruthy();
  });

  it("checks a theme and texts", () => {
    expect(parseDraft("theme", DEFAULT_THEME)).toEqual({ ok: true, value: DEFAULT_THEME });
    expect(parseDraft("theme", { ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, accent: "red" } }).ok).toBe(false);
    expect(parseDraft("strings", { "no.such.text": "x" })).toMatchObject({ ok: false });
    expect(parseDraft("strings", { "nav.menu_open": "  Menu  ", "nav.menu_close": "" })).toEqual({ ok: true, value: { "nav.menu_open": "Menu" } });
    // The built-in wording is not stored as an override.
    expect(cleanStrings({ "nav.menu_open": "Open menu" })).toEqual({});
  });

  it("changes nothing without drafts: existing content renders the same", () => {
    const live = { nav: { items: [], cta: { label: "Hi", href: "/" } }, footer: null, contact: null, announcement: null, errorPages: null, theme: null };
    const out = withDrafts(live, {});
    expect(out).toEqual(live);
    for (const k of Object.keys(live) as (keyof typeof live)[]) expect(out[k]).toBe(live[k]);
    expect(overlay("live", {}, "strings")).toBe("live");
  });

  it("lays a draft over its area only", () => {
    const live = { nav: null, footer: { a: 1 }, contact: null, announcement: null, errorPages: null, theme: null };
    const draftNav = { ...DEFAULT_NAV, cta: { label: "Draft", href: "/contact" } };
    const out = withDrafts(live, { nav: draftNav, strings: { "nav.menu_open": "x" } });
    expect(out.nav).toBe(draftNav);
    expect(out.footer).toBe(live.footer);
    expect(overlay({}, { strings: {} }, "strings")).toEqual({});
  });
});

describe("theme CSS for the live preview", () => {
  it("sets every variable for both schemes, while the public CSS stays empty for the default theme", () => {
    const css = themeCssFull(DEFAULT_THEME);
    for (const [k, v] of PALETTE_KEYS) {
      expect(css).toContain(`${v}:${DEFAULT_THEME.light[k]}`);
      expect(css).toContain(`${v}:${DEFAULT_THEME.dark[k]}`);
    }
    expect(css).toContain('[data-theme="dark"]');
    expect(css).toContain("--r1:");
    expect(themeCss(DEFAULT_THEME)).toBe("");
  });

  it("follows the edited values", () => {
    const t = { ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, accent: "#123456" }, radius: { ...DEFAULT_THEME.radius, r2: 3 } };
    const css = themeCssFull(t);
    expect(css).toContain("--accent:#123456");
    expect(css).toContain("--r2:3px");
  });
});
