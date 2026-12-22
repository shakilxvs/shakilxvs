"use client";

import { useMemo, useState, useTransition } from "react";
import { errorMap, FieldsEditor, type Errors } from "@/components/admin/cms/fields-editor";
import { confirmDialog } from "@/components/admin/controls/confirm";
import type { PageSnapshot, SectionDoc } from "@/lib/db/schema";
import type { SectionProblem } from "@/modules/site/admin-schema";
import { deletePage, discardPageDraft, unpublishPage } from "@/modules/site/admin-actions";
import { EMPTY_STYLE, isEmptyStyle, STYLE_FIELDS, STYLE_KEY, type Field } from "@/modules/site/fields";
import { GLOBALS } from "@/modules/site/globals";
import { sectionDef } from "@/modules/site/sections/registry";
import { SECTION_SOURCES, TESTIMONIAL_SECTIONS } from "@/modules/site/sections/sources";
import { contrastIssues, DEFAULT_THEME, FONT_OPTIONS, PALETTE_KEYS, type FontKey, type PaletteKey, type Theme } from "@/modules/site/theme";
import type { EditorProps } from "./editor";
import { moveItem } from "./history";
import { Icon, I } from "./icons";
import { themeComplete, THEME_GROUPS, type Area, type Doc, type Selection } from "./model";

const SEO_FIELDS: Field[] = [
  { key: "title", label: "Search title", kind: "text", max: 70, hint: "Shown in search results and browser tabs. Empty uses the page title." },
  { key: "description", label: "Search description", kind: "textarea", max: 200, rows: 3 },
  { key: "image", label: "Share image", kind: "image", hint: "Shown when the page is shared. Empty uses the site's image." },
  { key: "noindex", label: "Hide from search engines", kind: "bool" },
];

const HEX = /^#[0-9a-fA-F]{6}$/;

type Props = {
  sel: Selection | null;
  doc: Doc;
  commit: (next: Doc, group?: string | null) => void;
  choose: (s: Selection | null) => void;
  page: EditorProps["page"];
  problems: SectionProblem[];
  errorsFor: (a: Area) => Errors;
  stringDefs: EditorProps["stringDefs"];
  go: (href: string) => Promise<void>;
  reload: () => void;
  notify: (n: { tone: "ok" | "error"; text: string }) => void;
  openTestimonials: () => void;
};

export function Inspector(p: Props) {
  return (
    <aside className="se-insp" aria-label="Settings">
      <InspectorBody {...p} />
    </aside>
  );
}

function Head({ title, sub, onBack, children }: { title: string; sub?: string; onBack: () => void; children?: React.ReactNode }) {
  return (
    <header className="se-insp-h">
      <button type="button" className="se-ib se-insp-back" onClick={onBack} aria-label="Back to the list">
        <Icon d={I.back} />
      </button>
      <div className="se-insp-title">
        <h2>{title}</h2>
        {sub ? <p>{sub}</p> : null}
      </div>
      {children}
    </header>
  );
}

function InspectorBody(p: Props) {
  const { sel } = p;
  const back = () => p.choose(null);
  if (!sel) {
    return (
      <div className="se-insp-empty">
        <p className="se-insp-empty-h">Choose something to edit</p>
        <p>Pick a section on the left, or click any part of the preview. Changes save as a draft as you type; Publish puts them live.</p>
      </div>
    );
  }
  if (sel.kind === "section") return <SectionInspector {...p} id={sel.id} back={back} />;
  if (sel.kind === "area") {
    const g = GLOBALS[sel.key];
    const where = sel.key === "contact" ? "Used on the contact page and in the footer." : sel.key === "errorPages" ? "Shown when a page is missing or something breaks." : "Shows on every page.";
    return (
      <>
        <Head title={g.label} sub={where} onBack={back} />
        <div className="se-insp-body">
          <FieldsEditor
            fields={g.fields}
            value={p.doc.site[sel.key]}
            onChange={(v) => p.commit({ ...p.doc, site: { ...p.doc.site, [sel.key]: v } }, `area:${sel.key}`)}
            errors={p.errorsFor(sel.key)}
          />
        </div>
      </>
    );
  }
  if (sel.kind === "page") return <PageSettings {...p} back={back} />;
  if (sel.kind === "theme") return <ThemeInspector {...p} group={sel.group} back={back} />;
  return <TextsInspector {...p} group={sel.group} back={back} />;
}

function SectionInspector(p: Props & { id: string; back: () => void }) {
  const sections = p.doc.page.sections;
  const i = sections.findIndex((s) => s.id === p.id);
  const s = sections[i];
  if (!s) return <Head title="Section removed" sub="It is no longer on this page." onBack={p.back} />;
  const def = sectionDef(s.type);
  const setSections = (next: SectionDoc[], group: string | null = null) => p.commit({ ...p.doc, page: { ...p.doc.page, sections: next } }, group);
  const problem = p.problems.find((x) => x.id === s.id);
  const errors = errorMap(problem?.errors);
  const style = { ...EMPTY_STYLE, ...((s.props[STYLE_KEY] as object | undefined) ?? {}) };
  const label = def?.label ?? s.type;
  return (
    <>
      <Head title={label} sub={def?.description} onBack={p.back} />
      <div className="se-insp-tools" role="toolbar" aria-label={`${label} actions`}>
        <button type="button" className="se-ib" disabled={i === 0} onClick={() => setSections(moveItem(sections, i, i - 1))} aria-label="Move up" title="Move up">
          <Icon d={I.up} />
        </button>
        <button type="button" className="se-ib" disabled={i === sections.length - 1} onClick={() => setSections(moveItem(sections, i, i + 1))} aria-label="Move down" title="Move down">
          <Icon d={I.down} />
        </button>
        <button
          type="button"
          className="se-ib"
          onClick={() => {
            const copy: SectionDoc = { ...structuredClone(s), id: crypto.randomUUID() };
            const next = [...sections];
            next.splice(i + 1, 0, copy);
            setSections(next);
            p.choose({ kind: "section", id: copy.id });
          }}
          aria-label="Duplicate"
          title="Duplicate"
        >
          <Icon d={I.copy} />
        </button>
        <button
          type="button"
          className="se-ib"
          aria-pressed={!s.visible}
          onClick={() => setSections(sections.map((x) => (x.id === s.id ? { ...x, visible: !x.visible } : x)))}
          aria-label={s.visible ? "Hide on the page" : "Show on the page"}
          title={s.visible ? "Hide on the page" : "Show on the page"}
        >
          <Icon d={s.visible ? I.eye : I.eyeOff} />
        </button>
        <span className="se-insp-tools-gap" />
        <button
          type="button"
          className="se-ib"
          data-tone="danger"
          onClick={() => {
            setSections(sections.filter((x) => x.id !== s.id));
            p.choose(sections[i + 1] ? { kind: "section", id: sections[i + 1].id } : sections[i - 1] ? { kind: "section", id: sections[i - 1].id } : null);
            p.notify({ tone: "ok", text: `${label} removed. Undo brings it back.` });
          }}
          aria-label="Remove section"
          title="Remove section"
        >
          <Icon d={I.trash} />
        </button>
      </div>
      {!s.visible ? <p className="se-insp-note">Hidden: this section is kept but doesn&apos;t show on the page.</p> : null}
      <div className="se-insp-body">
        {def ? (
          <>
            {TESTIMONIAL_SECTIONS.has(s.type) ? (
              <div className="se-insp-source">
                <p>Shows your testimonials: add, edit, reorder, hide or approve them, and share the link that asks a client for one.</p>
                <button type="button" className="btn bs a-btn a-btn-sm" onClick={p.openTestimonials}>
                  Manage testimonials
                </button>
              </div>
            ) : null}
            <FieldsEditor
              fields={def.fields}
              value={{ ...def.defaults, ...s.props }}
              onChange={(v) => setSections(sections.map((x) => (x.id === s.id ? { ...x, props: v } : x)), `sec:${s.id}`)}
              errors={errors}
            />
            {(SECTION_SOURCES[s.type] ?? []).map((src) => (
              <div key={src.href} className="se-insp-source">
                <p>
                  This section also shows {src.what}. Edit those in {src.label}; changes there go live straight away.
                </p>
                <a className="btn bs a-btn a-btn-sm" href={src.href} target="_blank" rel="noopener">
                  Open {src.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </div>
            ))}
            <h3 className="se-insp-sub">Style</h3>
            <p className="a-hint" style={{ marginTop: -6 }}>
              Background, text colour, spacing and which screens show this section.
            </p>
            <FieldsEditor
              fields={STYLE_FIELDS}
              value={style}
              onChange={(v) => setSections(sections.map((x) => (x.id === s.id ? { ...x, props: { ...x.props, [STYLE_KEY]: v } } : x)), `sec:${s.id}:style`)}
              errors={errors}
              path={STYLE_KEY}
            />
            {!isEmptyStyle(style) ? (
              <button
                type="button"
                className="btn bs a-btn a-btn-sm"
                onClick={() =>
                  setSections(
                    sections.map((x) => {
                      if (x.id !== s.id) return x;
                      const { [STYLE_KEY]: _drop, ...rest } = x.props;
                      void _drop;
                      return { ...x, props: rest };
                    }),
                  )
                }
              >
                Back to the designed look
              </button>
            ) : null}
          </>
        ) : (
          <p className="a-err">This section type no longer exists. Remove it, or restore an older version from History.</p>
        )}
      </div>
    </>
  );
}

function PageSettings(p: Props & { back: () => void }) {
  const [pending, start] = useTransition();
  const draft = p.doc.page;
  const set = (next: PageSnapshot, group: string) => p.commit({ ...p.doc, page: next }, group);
  const act = (fn: () => Promise<{ status: string; message?: string }>, after: () => void) =>
    start(async () => {
      const r = await fn();
      if (r.status === "ok") after();
      else p.notify({ tone: "error", text: r.message ?? "That didn't work." });
    });
  const pageErr = p.errorsFor("page");
  return (
    <>
      <Head title="Page settings" sub={p.page.path} onBack={p.back} />
      <div className="se-insp-body">
        <div className="a-fields">
          <label className="field">
            Page title
            <span className="a-hint">Shown in the page list and used for search when the search title is empty.</span>
            <input className="input" value={draft.title} maxLength={160} onChange={(e) => set({ ...draft, title: e.target.value }, "page:title")} />
            {pageErr.page ? <p className="a-err">{pageErr.page}</p> : null}
          </label>
        </div>
        <h3 className="se-insp-sub">Search and sharing</h3>
        <FieldsEditor fields={SEO_FIELDS} value={draft.seo} onChange={(v) => set({ ...draft, seo: v as PageSnapshot["seo"] }, "page:seo")} />
        <h3 className="se-insp-sub">This page</h3>
        <div className="se-insp-actions">
          {p.page.live ? (
            <button
              type="button"
              className="btn bs a-btn a-btn-sm"
              disabled={pending}
              onClick={() =>
                void confirmDialog({
                  title: "Throw away every unpublished change to this page?",
                  body: "The live page stays as it is.",
                  confirmLabel: "Discard changes",
                }).then((yes) => yes && act(() => discardPageDraft(p.page.id), p.reload))
              }
            >
              Discard unpublished changes
            </button>
          ) : (
            <p className="a-hint">Not on the site yet. Publish to put it live.</p>
          )}
          {p.page.kind === "custom" && p.page.live ? (
            <button type="button" className="btn bs a-btn a-btn-sm" disabled={pending} onClick={() => act(() => unpublishPage(p.page.id), p.reload)}>
              Take off the site
            </button>
          ) : null}
          {p.page.kind === "custom" ? (
            <button
              type="button"
              className="btn bs a-btn a-btn-sm se-danger"
              disabled={pending}
              onClick={() =>
                void confirmDialog(`Delete ${p.page.path}? It comes off the site. A copy stays in History.`).then(
                  (yes) => yes && act(() => deletePage(p.page.id), () => void p.go("/admin/editor")),
                )
              }
            >
              Delete page
            </button>
          ) : (
            <p className="a-hint">Built-in pages always stay live. Hide sections to leave something out.</p>
          )}
        </div>
      </div>
    </>
  );
}

function ThemeInspector(p: Props & { group: (typeof THEME_GROUPS)[number]["id"]; back: () => void }) {
  const t = p.doc.theme;
  const set = (next: Theme, group: string) => p.commit({ ...p.doc, theme: next }, group);
  const title = THEME_GROUPS.find((g) => g.id === p.group)?.label ?? "Theme";
  const err = p.errorsFor("theme");
  const issues = useMemo(() => (themeComplete(t) ? contrastIssues(t) : []), [t]);
  const reset = (
    <button
      type="button"
      className="btn bs a-btn a-btn-sm"
      onClick={() => {
        if (p.group === "light" || p.group === "dark") set({ ...t, [p.group]: DEFAULT_THEME[p.group] }, "theme:reset");
        else if (p.group === "type") set({ ...t, fonts: DEFAULT_THEME.fonts, typeScale: DEFAULT_THEME.typeScale }, "theme:reset");
        else set({ ...t, radius: DEFAULT_THEME.radius }, "theme:reset");
      }}
    >
      Back to the default
    </button>
  );

  if (p.group === "light" || p.group === "dark") {
    const mode = p.group;
    const pal = t[mode];
    const setColor = (k: PaletteKey, v: string) => set({ ...t, [mode]: { ...pal, [k]: v } }, `theme:${mode}.${k}`);
    const mine = issues.filter((i) => i.mode === mode);
    return (
      <>
        <Head title={title} sub={mode === "dark" ? "The preview shows the dark scheme while you edit these." : "The preview updates as you pick."} onBack={p.back} />
        <div className="se-insp-body">
          {err.theme ? <p className="a-err">{err.theme}</p> : null}
          <div className="se-swatches">
            {PALETTE_KEYS.map(([k, , label]) => (
              <label key={k} className="se-swatch">
                <input type="color" className="se-swatch-pick" aria-label={`${label} colour picker`} value={HEX.test(pal[k]) ? pal[k] : "#000000"} onChange={(e) => setColor(k, e.target.value)} />
                <span className="se-swatch-label">{label}</span>
                <input
                  className="input se-swatch-hex"
                  data-theme-key={`${mode}.${k}`}
                  aria-label={`${label} hex value`}
                  value={pal[k]}
                  maxLength={7}
                  spellCheck={false}
                  aria-invalid={HEX.test(pal[k]) ? undefined : true}
                  onChange={(e) => setColor(k, e.target.value.trim())}
                />
              </label>
            ))}
          </div>
          <div className="se-contrast" data-testid="contrast" role="status">
            {!themeComplete(t) ? (
              <p className="a-err">Every colour needs a 6-digit hex value, e.g. #4f3fd8.</p>
            ) : mine.length ? (
              <ul>
                {mine.map((i) => (
                  <li key={i.label} className="a-err">
                    {i.label} is {i.ratio}:1; WCAG AA needs {i.min}:1.
                  </li>
                ))}
              </ul>
            ) : (
              <p className="a-hint">Every text and background pair passes WCAG AA.</p>
            )}
          </div>
          {reset}
        </div>
      </>
    );
  }
  if (p.group === "type") {
    return (
      <>
        <Head title={title} onBack={p.back} />
        <div className="se-insp-body">
          <div className="a-fields">
            {(["display", "body"] as const).map((slot) => (
              <label key={slot} className="field">
                {slot === "display" ? "Heading font" : "Body font"}
                <select className="input" value={t.fonts[slot]} onChange={(e) => set({ ...t, fonts: { ...t.fonts, [slot]: e.target.value as FontKey } }, `theme:font.${slot}`)}>
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label className="field">
              Heading size: {Math.round(t.typeScale * 100)}%
              <input type="range" min={0.8} max={1.25} step={0.05} value={t.typeScale} onChange={(e) => set({ ...t, typeScale: Number(e.target.value) }, "theme:scale")} />
            </label>
            {reset}
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      <Head title={title} sub="Corner radius in pixels, from small chips to large panels." onBack={p.back} />
      <div className="se-insp-body">
        <div className="a-fields">
          {(["r1", "r2", "r3", "r4"] as const).map((r, i) => (
            <label key={r} className="field se-radius">
              <span>{["Small", "Medium", "Large", "Extra large"][i]}</span>
              <span className="se-radius-row">
                <input type="range" min={0} max={48} value={t.radius[r]} onChange={(e) => set({ ...t, radius: { ...t.radius, [r]: Number(e.target.value) } }, `theme:${r}`)} aria-label={`${["Small", "Medium", "Large", "Extra large"][i]} radius`} />
                <span className="se-radius-demo" style={{ borderRadius: t.radius[r] }} aria-hidden="true" />
                <output>{t.radius[r]}px</output>
              </span>
            </label>
          ))}
          {reset}
        </div>
      </div>
    </>
  );
}

function TextsInspector(p: Props & { group: string; back: () => void }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const list = needle
    ? p.stringDefs.filter((d) => `${d.key} ${d.def} ${p.doc.strings[d.key] ?? ""}`.toLowerCase().includes(needle))
    : p.stringDefs.filter((d) => d.group === p.group);
  const err = p.errorsFor("strings");
  const set = (key: string, v: string) => {
    const next = { ...p.doc.strings };
    if (v === "") delete next[key];
    else next[key] = v;
    p.commit({ ...p.doc, strings: next }, `str:${key}`);
  };
  return (
    <>
      <Head title={needle ? "Search results" : p.group} sub="Leave a text empty to use the original wording." onBack={p.back} />
      <div className="se-insp-body">
        <label className="se-search">
          <Icon d={I.search} size={16} />
          <input className="se-search-in" placeholder="Find a text anywhere" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a text anywhere" />
        </label>
        {err.strings ? <p className="a-err">{err.strings}</p> : null}
        <div className="a-fields">
          {list.map((d) => {
            const v = p.doc.strings[d.key] ?? "";
            const long = d.def.length > 70;
            const id = `str-${d.key}`;
            const name = d.label ?? (d.def.length > 64 ? `${d.def.slice(0, 62)}…` : d.def);
            return (
              <div key={d.key} className="field">
                <label htmlFor={id}>{name}</label>
                {d.hint || needle ? <span className="a-hint">{[needle ? d.group : "", d.hint ?? ""].filter(Boolean).join(". ")}</span> : null}
                {d.options ? (
                  <select id={id} className="input" value={v || d.def} data-string-key={d.key} onChange={(e) => set(d.key, e.target.value === d.def ? "" : e.target.value)}>
                    {d.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : long ? (
                  <textarea id={id} className="input" rows={3} value={v} placeholder={d.def} data-string-key={d.key} onChange={(e) => set(d.key, e.target.value)} />
                ) : (
                  <input id={id} className="input" value={v} placeholder={d.def} data-string-key={d.key} onChange={(e) => set(d.key, e.target.value)} />
                )}
                {err[d.key] ? <p className="a-err">{err[d.key]}</p> : null}
              </div>
            );
          })}
          {!list.length ? <p className="a-hint">No text matches “{q}”.</p> : null}
        </div>
      </div>
    </>
  );
}
