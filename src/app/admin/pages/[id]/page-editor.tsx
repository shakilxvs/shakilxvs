"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { setFlash, takeFlash } from "@/components/admin/cms/flash";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { errorMap, FieldsEditor } from "@/components/admin/cms/fields-editor";
import { PageHead, StatusPill } from "@/components/admin/ui";
import type { PageSnapshot, SectionDoc } from "@/lib/db/schema";
import type { SectionProblem } from "@/modules/site/admin-schema";
import {
  deletePage,
  discardPageDraft,
  publishPage,
  restorePageRevision,
  savePageDraft,
  unpublishPage,
} from "@/modules/site/admin-actions";
import type { Field } from "@/modules/site/fields";
import { sectionDef, sectionTypesFor } from "@/modules/site/sections/registry";

type EditorPage = {
  id: string;
  slug: string;
  path: string;
  kind: "system" | "custom";
  status: string;
  dirty: boolean;
  publishedAt: string | null;
  draft: PageSnapshot;
};

const SEO_FIELDS: Field[] = [
  { key: "title", label: "Search title", kind: "text", max: 70, hint: "Shown in search results and tabs. Empty uses the page title." },
  { key: "description", label: "Search description", kind: "textarea", max: 200, rows: 2 },
  { key: "image", label: "Share image", kind: "image", hint: "Shown when the page is shared. Empty uses the site's image." },
  { key: "noindex", label: "Hide from search engines", kind: "bool" },
];

const AUTOSAVE_MS = 1000;

export function PageEditor({
  page,
  revisions,
  audit,
}: {
  page: EditorPage;
  revisions: { id: string; note: string; at: string }[];
  audit: { id: string; what: string; at: string }[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(page.draft.title);
  const [seo, setSeo] = useState(page.draft.seo);
  const [sections, setSections] = useState<SectionDoc[]>(page.draft.sections);
  const [selected, setSelected] = useState<string | null>(page.draft.sections[0]?.id ?? null);
  const [problems, setProblems] = useState<SectionProblem[]>([]);
  const [dirty, setDirty] = useState(page.dirty);
  const [seenDirty, setSeenDirty] = useState(page.dirty);
  if (seenDirty !== page.dirty) {
    // The server's flag changed (after publish): follow it.
    setSeenDirty(page.dirty);
    setDirty(page.dirty);
  }
  const [save, setSave] = useState<{ state: "idle" | "saving" | "saved" | "error"; text: string }>({ state: "idle", text: "" });
  const [notice, setNotice] = useState(() => takeFlash<{ tone: "ok" | "error"; text: string }>(page.id));
  const [adding, setAdding] = useState(false);
  const [pending, start] = useTransition();
  const [dragId, setDragId] = useState<string | null>(null);
  const version = useRef(0);
  const first = useRef(true);

  // Debounced autosave of the working copy.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const v = ++version.current;
    setSave({ state: "saving", text: "Saving…" });
    const t = setTimeout(async () => {
      try {
        const r = await savePageDraft(page.id, { title, seo, sections });
        if (v !== version.current) return;
        if (r.status === "ok") {
          setProblems(r.problems);
          setDirty(r.dirty);
          setSave({ state: "saved", text: `Draft saved ${new Date(r.savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` });
        } else setSave({ state: "error", text: r.message });
      } catch {
        if (v === version.current) setSave({ state: "error", text: "Could not save. Check your connection." });
      }
    }, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [title, seo, sections, page.id]);

  const sel = sections.find((s) => s.id === selected) ?? null;
  const selDef = sel ? sectionDef(sel.type) : undefined;
  const problemsById = useMemo(() => new Map(problems.map((p) => [p.id, p])), [problems]);
  const addable = useMemo(() => sectionTypesFor(page.slug), [page.slug]);

  const update = (id: string, patch: Partial<SectionDoc>) => setSections((all) => all.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const move = (from: number, to: number) =>
    setSections((all) => {
      if (to < 0 || to >= all.length || from === to) return all;
      const next = [...all];
      const [it] = next.splice(from, 1);
      next.splice(to, 0, it);
      return next;
    });
  const duplicate = (i: number) =>
    setSections((all) => {
      const copy = { ...structuredClone(all[i]), id: crypto.randomUUID() };
      const next = [...all];
      next.splice(i + 1, 0, copy);
      setSelected(copy.id);
      return next;
    });
  const remove = (id: string) => {
    if (!confirm("Remove this section from the draft? You can restore it from a revision until you publish.")) return;
    setSections((all) => all.filter((s) => s.id !== id));
    if (selected === id) setSelected(null);
  };
  const add = (type: string) => {
    const def = sectionDef(type);
    if (!def) return;
    const s: SectionDoc = { id: crypto.randomUUID(), type, props: structuredClone(def.defaults), visible: true };
    const at = sel ? sections.indexOf(sel) + 1 : sections.length;
    setSections((all) => [...all.slice(0, at), s, ...all.slice(at)]);
    setSelected(s.id);
    setAdding(false);
  };

  const act = (fn: () => Promise<{ status: string; message?: string; redirectTo?: string }>) =>
    start(async () => {
      const r = await fn();
      const n = { tone: r.status === "ok" ? ("ok" as const) : ("error" as const), text: r.message ?? "" };
      setNotice(n);
      if (r.status === "ok") {
        setFlash(page.id, n);
        if (r.redirectTo) router.push(r.redirectTo);
        else router.refresh();
      }
    });

  const saving = save.state === "saving";
  return (
    <>
      <PageHead
        title={title || "Untitled page"}
        lead={
          <>
            <Link href="/admin/pages">Pages</Link> · {page.path} · <StatusPill status={page.status} />
            {dirty && page.status === "published" ? (
              <>
                {" "}
                <StatusPill status="draft" label="Unpublished changes" />
              </>
            ) : null}
          </>
        }
      >
        <a className="btn bs a-btn" href={`/api/cms/draft?slug=${encodeURIComponent(page.slug)}`} target="_blank" rel="noopener">
          Preview draft
        </a>
        <button
          type="button"
          className="btn bp a-btn"
          disabled={pending || saving || problems.length > 0}
          onClick={() => act(() => publishPage(page.id))}
          data-testid="publish"
        >
          {pending ? "Working…" : "Publish"}
        </button>
      </PageHead>

      <p role="status" aria-live="polite" className="a-hint" data-save-state={save.state} style={{ margin: "0 0 12px" }}>
        {save.text}
        {problems.length ? ` · ${problems.length} section${problems.length === 1 ? "" : "s"} need a look before publishing.` : ""}
      </p>
      {notice ? (
        <p className="a-banner" data-tone={notice.tone === "ok" ? "ok" : "error"} role="alert" style={{ margin: "0 0 16px" }}>
          {notice.text}
        </p>
      ) : null}

      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-labelledby="pe-sections">
            <div className="a-card-h">
              <h2 id="pe-sections">Sections</h2>
              <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setAdding((a) => !a)} aria-expanded={adding}>
                Add section
              </button>
            </div>
            {adding ? (
              <div className="a-card-b" role="group" aria-label="Section library">
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 8 }}>
                  {addable.map((d) => (
                    <li key={d.type}>
                      <button type="button" className="btn bs a-btn a-btn-sm" style={{ width: "100%", justifyContent: "flex-start", textAlign: "left" }} onClick={() => add(d.type)}>
                        {d.label}
                        {d.pages ? "" : " ·  block"}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <ol style={{ listStyle: "none", margin: 0, padding: 8, display: "flex", flexDirection: "column", gap: 6 }} aria-label="Page sections in order">
              {sections.map((s, i) => {
                const def = sectionDef(s.type);
                const bad = problemsById.has(s.id);
                return (
                  <li
                    key={s.id}
                    draggable
                    data-section-type={s.type}
                    onDragStart={() => setDragId(s.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragId) move(sections.findIndex((x) => x.id === dragId), i);
                      setDragId(null);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "6px 8px",
                      borderRadius: 12,
                      background: selected === s.id ? "var(--accent-soft)" : undefined,
                      opacity: s.visible ? 1 : 0.55,
                      cursor: "grab",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setSelected(s.id)}
                      aria-current={selected === s.id ? "true" : undefined}
                      style={{ flex: 1, textAlign: "left", background: "none", border: 0, font: "inherit", color: "inherit", cursor: "pointer", minHeight: 36 }}
                    >
                      <strong>{def?.label ?? s.type}</strong>
                      {s.visible ? "" : " (hidden)"}
                      {bad ? <span className="a-err" style={{ display: "inline", marginLeft: 6 }}>needs a look</span> : null}
                    </button>
                    <button type="button" className="a-icon-btn" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${def?.label ?? s.type} up`}>
                      ↑
                    </button>
                    <button type="button" className="a-icon-btn" disabled={i === sections.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${def?.label ?? s.type} down`}>
                      ↓
                    </button>
                    <button
                      type="button"
                      className="a-icon-btn"
                      aria-pressed={!s.visible}
                      onClick={() => update(s.id, { visible: !s.visible })}
                      aria-label={`${s.visible ? "Hide" : "Show"} ${def?.label ?? s.type}`}
                      title={s.visible ? "Hide" : "Show"}
                    >
                      {s.visible ? "◉" : "○"}
                    </button>
                    <button type="button" className="a-icon-btn" onClick={() => duplicate(i)} aria-label={`Duplicate ${def?.label ?? s.type}`} title="Duplicate">
                      ⧉
                    </button>
                    <button type="button" className="a-icon-btn" onClick={() => remove(s.id)} aria-label={`Remove ${def?.label ?? s.type}`} title="Remove">
                      ×
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>

          {sel && selDef ? (
            <section className="a-card" aria-labelledby="pe-edit">
              <div className="a-card-h">
                <h2 id="pe-edit">{selDef.label}</h2>
              </div>
              <div className="a-card-b">
                {selDef.description ? <p className="a-hint">{selDef.description}</p> : null}
                <FieldsEditor
                  fields={selDef.fields}
                  value={{ ...selDef.defaults, ...sel.props }}
                  onChange={(props) => update(sel.id, { props })}
                  errors={errorMap(problemsById.get(sel.id)?.errors)}
                />
              </div>
            </section>
          ) : null}
        </div>

        <div className="a-stack">
          <section className="a-card" aria-labelledby="pe-page">
            <div className="a-card-h">
              <h2 id="pe-page">Page</h2>
            </div>
            <div className="a-card-b a-fields">
              <label className="field">
                Title
                <input className="input" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
              </label>
            </div>
          </section>
          <section className="a-card" aria-labelledby="pe-seo">
            <div className="a-card-h">
              <h2 id="pe-seo">Search and sharing</h2>
            </div>
            <div className="a-card-b">
              <FieldsEditor fields={SEO_FIELDS} value={seo} onChange={(v) => setSeo(v as PageSnapshot["seo"])} />
            </div>
          </section>
          <section className="a-card" aria-labelledby="pe-pub">
            <div className="a-card-h">
              <h2 id="pe-pub">Publishing</h2>
            </div>
            <div className="a-card-b" style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
              <span className="a-hint">{page.publishedAt ? `Last published ${page.publishedAt}` : "Not published yet."}</span>
              {page.publishedAt && dirty ? (
                <button
                  type="button"
                  className="btn bs a-btn a-btn-sm"
                  disabled={pending}
                  onClick={() => confirm("Throw away every unpublished change?") && act(() => discardPageDraft(page.id))}
                >
                  Discard unpublished changes
                </button>
              ) : null}
              {page.kind === "custom" && page.status === "published" ? (
                <button type="button" className="btn bs a-btn a-btn-sm" disabled={pending} onClick={() => act(() => unpublishPage(page.id))}>
                  Unpublish
                </button>
              ) : null}
              {page.kind === "custom" ? (
                <button
                  type="button"
                  className="btn bs a-btn a-btn-sm"
                  disabled={pending}
                  onClick={() => confirm(`Delete ${page.path}? It comes off the site.`) && act(() => deletePage(page.id))}
                >
                  Delete page
                </button>
              ) : null}
            </div>
          </section>
          <section className="a-card" aria-labelledby="pe-rev">
            <div className="a-card-h">
              <h2 id="pe-rev">Revisions</h2>
            </div>
            <div className="a-card-b">
              {revisions.length ? (
                <ul className="a-feed" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {revisions.map((r) => (
                    <li key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", padding: "4px 0" }}>
                      <span>
                        {r.note} <span className="a-hint">{r.at}</span>
                      </span>
                      <button
                        type="button"
                        className="btn bs a-btn a-btn-sm"
                        disabled={pending}
                        onClick={() => act(() => restorePageRevision(page.id, r.id))}
                      >
                        Restore
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="a-hint">A revision is kept each time you publish (the last 20).</p>
              )}
            </div>
          </section>
          <section className="a-card" aria-labelledby="pe-audit">
            <div className="a-card-h">
              <h2 id="pe-audit">Activity</h2>
            </div>
            <div className="a-card-b">
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {audit.map((a) => (
                  <li key={a.id}>
                    {a.what} <span className="a-hint">{a.at}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
