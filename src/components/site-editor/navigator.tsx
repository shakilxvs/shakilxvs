"use client";

import { useMemo, useRef, useState } from "react";
import type { SectionDoc } from "@/lib/db/schema";
import { contentToPlainText, isRichDoc } from "@/lib/rich-text";
import type { SectionProblem } from "@/modules/site/admin-schema";
import { DRAFT_LABELS, type DraftKey } from "@/modules/site/drafts";
import { GLOBAL_KEYS, GLOBALS, type GlobalKey } from "@/modules/site/globals";
import { sectionDef, sectionTypesFor } from "@/modules/site/sections/registry";
import { contrastIssues } from "@/modules/site/theme";
import { TestimonialsManager } from "@/components/admin/cms/testimonials-manager";
import type { EditorProps } from "./editor";
import { moveItem } from "./history";
import { Icon, I } from "./icons";
import { themeComplete, THEME_GROUPS, type Area, type Doc, type Panel, type Selection } from "./model";

type Props = {
  panel: Panel;
  doc: Doc;
  sel: Selection | null;
  choose: (s: Selection | null) => void;
  commit: (next: Doc, group?: string | null) => void;
  slug: string;
  problems: SectionProblem[];
  stringDefs: EditorProps["stringDefs"];
  pending: DraftKey[];
  areaErrors: Partial<Record<Area, { path: string; message: string }[]>>;
  setScheme: (s: "light" | "dark") => void;
  testimonials: EditorProps["testimonials"];
  onTestimonialsChanged: () => void;
};

const PANEL_TITLES: Record<Panel, string> = { page: "This page", theme: "Theme", texts: "Texts", site: "Site-wide", testimonials: "Testimonials" };

/** A short line that tells two sections of the same type apart (their heading, usually). */
export function sectionSummary(s: SectionDoc): string {
  const p = s.props ?? {};
  for (const k of ["heading", "title", "headline", "lines", "kicker", "text", "body", "label"]) {
    const v = p[k];
    const text = Array.isArray(v) ? v.filter((x) => typeof x === "string").join(" ") : typeof v === "string" ? (isRichDoc(v) ? contentToPlainText(v) : v) : "";
    const clean = text.replace(/[#*_`>[\]]/g, "").replace(/\s+/g, " ").trim();
    if (clean) return clean.length > 52 ? `${clean.slice(0, 50)}…` : clean;
  }
  return "";
}

export function Navigator(p: Props) {
  return (
    <aside className="se-nav" aria-label={PANEL_TITLES[p.panel]}>
      <h2 className="se-nav-h">{PANEL_TITLES[p.panel]}</h2>
      {p.panel === "page" ? <PageOutline {...p} /> : null}
      {p.panel === "theme" ? <ThemeGroups {...p} /> : null}
      {p.panel === "texts" ? <TextGroups {...p} /> : null}
      {p.panel === "site" ? <SiteAreas {...p} /> : null}
      {p.panel === "testimonials" ? (
        <div className="se-nav-pad">
          <TestimonialsManager {...p.testimonials} onChanged={p.onTestimonialsChanged} />
        </div>
      ) : null}
    </aside>
  );
}

function Row({
  active,
  onClick,
  icon,
  label,
  sub,
  flag,
  testId,
}: {
  active: boolean;
  onClick: () => void;
  icon: string;
  label: string;
  sub?: string;
  flag?: "pending" | "problem";
  testId?: string;
}) {
  return (
    <button type="button" className="se-row" aria-current={active ? "true" : undefined} onClick={onClick} data-testid={testId}>
      <Icon d={icon} />
      <span className="se-row-text">
        <span className="se-row-label">{label}</span>
        {sub ? <span className="se-row-sub">{sub}</span> : null}
      </span>
      {flag === "problem" ? <span className="se-flag" data-tone="problem" title="Some fields need a look" aria-label="Some fields need a look" /> : null}
      {flag === "pending" ? <span className="se-flag" title="Unpublished changes" aria-label="Unpublished changes" /> : null}
    </button>
  );
}

const isArea = (s: Selection | null, key: GlobalKey) => s?.kind === "area" && s.key === key;
const areaFlag = (p: Props, key: GlobalKey) => (p.areaErrors[key]?.length ? "problem" : p.pending.includes(key) ? "pending" : undefined);

function PageOutline(p: Props) {
  const sections = p.doc.page.sections;
  const [adding, setAdding] = useState(false);
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const problemIds = useMemo(() => new Set(p.problems.map((x) => x.id)), [p.problems]);
  const setSections = (next: SectionDoc[], group: string | null = null) => p.commit({ ...p.doc, page: { ...p.doc.page, sections: next } }, group);

  const toggle = (s: SectionDoc) => setSections(sections.map((x) => (x.id === s.id ? { ...x, visible: !x.visible } : x)));

  return (
    <div className="se-nav-body">
      <Row active={isArea(p.sel, "announcement")} onClick={() => p.choose({ kind: "area", key: "announcement" })} icon={I.megaphone} label="Announcement bar" sub={p.doc.site.announcement?.enabled ? "On" : "Off"} flag={areaFlag(p, "announcement")} />
      <Row active={isArea(p.sel, "nav")} onClick={() => p.choose({ kind: "area", key: "nav" })} icon={I.header} label="Header" sub="Menu and button" flag={areaFlag(p, "nav")} />

      <div className="se-sec-h">
        <span>Sections</span>
        <span className="se-count-quiet">{sections.length}</span>
      </div>
      {sections.length ? (
        <ol className="se-secs" onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDrag((d) => (d ? { ...d, over: d.from } : d))}>
          {sections.map((s, i) => {
            const def = sectionDef(s.type);
            const active = p.sel?.kind === "section" && p.sel.id === s.id;
            const summary = sectionSummary(s);
            return (
              <li
                key={s.id}
                className="se-sec"
                data-section-id={s.id}
                data-active={active ? "true" : undefined}
                data-hidden={s.visible ? undefined : "true"}
                data-drop={drag && drag.over === i && drag.from !== i ? (drag.from < i ? "after" : "before") : undefined}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", s.id);
                  setDrag({ from: i, over: i });
                }}
                onDragOver={(e) => {
                  if (!drag) return;
                  e.preventDefault();
                  if (drag.over !== i) setDrag({ ...drag, over: i });
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag && drag.from !== i) setSections(moveItem(sections, drag.from, i));
                  setDrag(null);
                }}
                onDragEnd={() => setDrag(null)}
              >
                <span className="se-grip" aria-hidden="true" title="Drag to reorder">
                  <Icon d={I.grip} size={16} />
                </span>
                <button
                  type="button"
                  className="se-sec-main"
                  aria-current={active ? "true" : undefined}
                  onClick={() => p.choose({ kind: "section", id: s.id })}
                  onKeyDown={(e) => {
                    // Alt + arrow moves the section (the keyboard path for drag and drop).
                    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                    e.preventDefault();
                    const to = e.key === "ArrowUp" ? i - 1 : i + 1;
                    if (to < 0 || to >= sections.length) return;
                    setSections(moveItem(sections, i, to));
                    requestAnimationFrame(() => (document.querySelector(`[data-section-id="${s.id}"] .se-sec-main`) as HTMLElement | null)?.focus());
                  }}
                  aria-describedby="se-reorder-hint"
                >
                  <span className="se-row-label">{def?.label ?? s.type}</span>
                  {summary ? <span className="se-row-sub">{summary}</span> : null}
                </button>
                {problemIds.has(s.id) ? <span className="se-flag" data-tone="problem" title="Some fields need a look" aria-label="Some fields need a look" /> : null}
                <button
                  type="button"
                  className="se-ib se-sec-eye"
                  onClick={() => toggle(s)}
                  aria-pressed={!s.visible}
                  aria-label={s.visible ? `Hide ${def?.label ?? "section"}` : `Show ${def?.label ?? "section"}`}
                  title={s.visible ? "Hide on the page" : "Show on the page"}
                >
                  <Icon d={s.visible ? I.eye : I.eyeOff} size={16} />
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="se-empty-note">No sections yet. Add the first one from the library.</p>
      )}
      <p id="se-reorder-hint" className="se-sr">
        Drag a section, or press Alt with the up or down arrow, to move it.
      </p>
      <button type="button" className="se-add" aria-expanded={adding} onClick={() => setAdding((a) => !a)} data-testid="add-section">
        <Icon d={I.plus} size={16} /> Add section
      </button>
      {adding ? (
        <Library
          slug={p.slug}
          onPick={(type) => {
            const def = sectionDef(type);
            if (!def) return;
            const s: SectionDoc = { id: crypto.randomUUID(), type, props: structuredClone(def.defaults) as Record<string, unknown>, visible: true };
            const at = p.sel?.kind === "section" ? sections.findIndex((x) => x.id === (p.sel as { id: string }).id) + 1 : sections.length;
            const next = [...sections];
            next.splice(at > 0 ? at : sections.length, 0, s);
            setSections(next);
            setAdding(false);
            p.choose({ kind: "section", id: s.id });
          }}
          onClose={() => setAdding(false)}
        />
      ) : null}

      <Row active={isArea(p.sel, "footer")} onClick={() => p.choose({ kind: "area", key: "footer" })} icon={I.footer} label="Footer" sub="Columns, links and note" flag={areaFlag(p, "footer")} />
      <div className="se-nav-sep" />
      <Row active={p.sel?.kind === "page"} onClick={() => p.choose({ kind: "page" })} icon={I.settings} label="Page settings" sub="Title, search and sharing" flag={p.areaErrors.page?.length ? "problem" : undefined} testId="page-settings" />
    </div>
  );
}

function Library({ slug, onPick, onClose }: { slug: string; onPick: (type: string) => void; onClose: () => void }) {
  const types = sectionTypesFor(slug);
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const shown = types.filter((t) => `${t.label} ${t.description ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const own = shown.filter((t) => t.pages);
  const lib = shown.filter((t) => !t.pages);
  return (
    <div className="se-lib" role="region" aria-label="Section library" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <label className="se-search">
        <Icon d={I.search} size={16} />
        <input ref={input} autoFocus className="se-search-in" placeholder="Find a section" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a section" />
      </label>
      {[
        { label: "Made for this page", items: own },
        { label: "Blocks for any page", items: lib },
      ].map((g) =>
        g.items.length ? (
          <div key={g.label} className="se-lib-group">
            <p className="se-lib-h">{g.label}</p>
            {g.items.map((t) => (
              <button key={t.type} type="button" className="se-lib-item" onClick={() => onPick(t.type)}>
                <span className="se-row-label">{t.label}</span>
                {t.description ? <span className="se-row-sub">{t.description}</span> : null}
              </button>
            ))}
          </div>
        ) : null,
      )}
      {!shown.length ? <p className="se-empty-note">No section matches “{q}”.</p> : null}
    </div>
  );
}

function ThemeGroups(p: Props) {
  const issues = themeComplete(p.doc.theme) ? contrastIssues(p.doc.theme) : [];
  const flag = p.areaErrors.theme?.length ? "problem" : p.pending.includes("theme") ? "pending" : undefined;
  return (
    <div className="se-nav-body">
      {THEME_GROUPS.map((g) => {
        const n = g.id === "light" || g.id === "dark" ? issues.filter((i) => i.mode === g.id).length : 0;
        return (
          <Row
            key={g.id}
            active={p.sel?.kind === "theme" && p.sel.group === g.id}
            onClick={() => {
              p.choose({ kind: "theme", group: g.id });
              p.setScheme(g.id === "dark" ? "dark" : "light");
            }}
            icon={g.id === "dark" ? I.moon : g.id === "light" ? I.sun : g.id === "type" ? I.texts : I.site}
            label={g.label}
            sub={n ? `${n} contrast ${n === 1 ? "warning" : "warnings"}` : undefined}
            flag={n ? "problem" : undefined}
          />
        );
      })}
      <p className="se-nav-note">
        Theme changes show in the preview straight away and go live with Publish.
        {flag === "pending" ? " The theme has unpublished changes." : ""}
      </p>
    </div>
  );
}

function TextGroups(p: Props) {
  const groups = useMemo(() => {
    const m = new Map<string, { total: number; changed: number }>();
    for (const d of p.stringDefs) {
      const g = m.get(d.group) ?? { total: 0, changed: 0 };
      g.total += 1;
      if (p.doc.strings[d.key]) g.changed += 1;
      m.set(d.group, g);
    }
    return [...m.entries()];
  }, [p.stringDefs, p.doc.strings]);
  return (
    <div className="se-nav-body">
      {groups.map(([g, n]) => (
        <Row
          key={g}
          active={p.sel?.kind === "texts" && p.sel.group === g}
          onClick={() => p.choose({ kind: "texts", group: g })}
          icon={I.texts}
          label={g}
          sub={n.changed ? `${n.changed} of ${n.total} changed` : `${n.total} texts`}
        />
      ))}
      <p className="se-nav-note">
        Short texts used across the site: buttons, form labels, messages.
        {p.pending.includes("strings") ? " Texts have unpublished changes." : ""}
      </p>
    </div>
  );
}

function SiteAreas(p: Props) {
  return (
    <div className="se-nav-body">
      {GLOBAL_KEYS.map((k) => (
        <Row
          key={k}
          active={isArea(p.sel, k)}
          onClick={() => p.choose({ kind: "area", key: k })}
          icon={k === "nav" ? I.header : k === "footer" ? I.footer : k === "announcement" ? I.megaphone : I.site}
          label={DRAFT_LABELS[k] ?? GLOBALS[k].label}
          flag={areaFlag(p, k)}
        />
      ))}
      <p className="se-nav-note">These show on every page. Changes stay in the draft until you publish.</p>
    </div>
  );
}
