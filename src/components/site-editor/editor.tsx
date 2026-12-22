"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useTransition } from "react";
import { errorMap } from "@/components/admin/cms/fields-editor";
import { confirmDialog } from "@/components/admin/controls/confirm";
import type { PageSnapshot } from "@/lib/db/schema";
import { savePageDraft } from "@/modules/site/admin-actions";
import type { SectionProblem } from "@/modules/site/admin-schema";
import { DRAFT_LABELS, type DraftKey } from "@/modules/site/drafts";
import { publishEditor, restoreToDraft, saveSiteDraft } from "@/modules/site/editor-actions";
import { GLOBALS, type GlobalKey } from "@/modules/site/globals";
import { sectionDef } from "@/modules/site/sections/registry";
import { themeCssFull, type Theme } from "@/modules/site/theme";
import { initHistory, record, redo, undo, type History } from "./history";
import { Inspector } from "./inspector";
import { AREA_TARGET, AREAS, areaValue, changedAreas, fingerprint, themeComplete, withArea, type Area, type Doc, type Panel, type Selection } from "./model";
import { Navigator } from "./navigator";
import { AREA_PREFIX, isEditorMessage, type FrameMessage, type ParentMessage } from "./protocol";
import { Icon, I } from "./icons";
import { HistoryDialog, NewPageDialog, PublishDialog } from "./dialogs";
import type { TestimonialRow } from "@/modules/showcase/admin";

export type EditorProps = {
  panel: Panel;
  pages: { id: string; slug: string; title: string; path: string; kind: "system" | "custom"; unpublished: boolean }[];
  page: { id: string; slug: string; path: string; kind: "system" | "custom"; live: boolean; dirty: boolean; draft: PageSnapshot };
  site: Record<GlobalKey, Record<string, unknown>>;
  theme: Theme;
  strings: Record<string, string>;
  pendingSite: DraftKey[];
  /** `options`: a choice string (shown as a select named `label`). */
  stringDefs: { key: string; group: string; def: string; hint?: string; label?: string; options?: readonly { value: string; label: string }[] }[];
  history: { id: string; area: Area; label: string; note: string; at: string; when: string }[];
  testimonials: { rows: TestimonialRow[]; link: string; origin: string };
};

const DEVICES = { desktop: { w: 1280, label: "Desktop" }, tablet: { w: 820, label: "Tablet" }, phone: { w: 390, label: "Phone" } } as const;
type Device = keyof typeof DEVICES;
const AUTOSAVE_MS = 450;

type SaveState = { state: "idle" | "saving" | "saved" | "error"; text: string };

type Action = { type: "set"; doc: Doc; group: string | null } | { type: "undo" } | { type: "redo" };
function reducer(h: History<Doc>, a: Action): History<Doc> {
  if (a.type === "undo") return undo(h);
  if (a.type === "redo") return redo(h);
  return record(h, a.doc, a.group);
}

export function SiteEditor(props: EditorProps) {
  const router = useRouter();
  const initial: Doc = useMemo(() => ({ page: props.page.draft, site: props.site, theme: props.theme, strings: props.strings }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [hist, dispatch] = useReducer(reducer, initial, initHistory);
  const doc = hist.present;
  // What the server last accepted, per area: a ref for timers and actions, mirrored in state for render.
  const [savedFp, setSavedFp] = useState<Partial<Record<Area, string>>>(() => Object.fromEntries(AREAS.map((a) => [a, fingerprint(areaValue(initial, a))])));
  const saved = useRef(savedFp);
  const markSaved = useCallback((a: Area, fp: string) => {
    saved.current = { ...saved.current, [a]: fp };
    setSavedFp(saved.current);
  }, []);
  const seq = useRef<Partial<Record<Area, number>>>({});

  const [panel, setPanel] = useState<Panel>(props.panel);
  const [sel, setSel] = useState<Selection | null>(() =>
    props.panel === "theme" ? { kind: "theme", group: "light" } : props.panel === "site" ? { kind: "area", key: "nav" } : props.panel === "texts" ? { kind: "texts", group: props.stringDefs[0]?.group ?? "" } : null,
  );
  const [device, setDevice] = useState<Device>("desktop");
  const [scheme, setScheme] = useState<"light" | "dark">("light");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [save, setSave] = useState<SaveState>({ state: "idle", text: "All changes saved" });
  const [problems, setProblems] = useState<SectionProblem[]>([]);
  const [areaErrors, setAreaErrors] = useState<Partial<Record<Area, { path: string; message: string }[]>>>({});
  const [pageDirty, setPageDirty] = useState(props.page.dirty);
  const [pending, setPending] = useState<DraftKey[]>(props.pendingSite);
  const [frameBusy, setFrameBusy] = useState(true);
  const [dialog, setDialog] = useState<null | "publish" | "history" | "new">(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, startBusy] = useTransition();

  const commit = useCallback((next: Doc, group: string | null = null) => dispatch({ type: "set", doc: next, group }), []);

  /* ------------------------------------------------------------ preview frame */
  const frame = useRef<HTMLIFrameElement>(null);
  const post = useCallback((m: ParentMessage) => frame.current?.contentWindow?.postMessage(m, window.location.origin), []);
  const targetOf = useCallback((s: Selection | null): { target: string | null; label: string } => {
    if (s?.kind === "section") {
      const sec = doc.page.sections.find((x) => x.id === s.id);
      return { target: s.id, label: sectionDef(sec?.type ?? "")?.label ?? "Section" };
    }
    if (s?.kind === "area" && AREA_TARGET[s.key]) return { target: AREA_TARGET[s.key]!, label: GLOBALS[s.key].label };
    return { target: null, label: "" };
  }, [doc.page.sections]);

  // The latest values, for message handlers and timers (kept in step after each render).
  const selRef = useRef(sel);
  const themeRef = useRef(doc.theme);
  const schemeRef = useRef(scheme);
  const latest = useRef(doc);
  useLayoutEffect(() => {
    selRef.current = sel;
    themeRef.current = doc.theme;
    schemeRef.current = scheme;
    latest.current = doc;
  });

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow || !isEditorMessage(e.data)) return;
      const m = e.data as FrameMessage;
      if (m.sx === "ready") {
        setFrameBusy(false);
        if (themeComplete(themeRef.current)) post({ sx: "theme", css: themeCssFull(themeRef.current) });
        post({ sx: "scheme", value: schemeRef.current });
        post({ sx: "select", ...targetOf(selRef.current), scroll: true });
      } else if (m.sx === "refreshed") {
        setFrameBusy(false);
      } else if (m.sx === "pick") {
        setPanel("page");
        setView("edit");
        if (m.target.startsWith(AREA_PREFIX)) {
          const key = (Object.entries(AREA_TARGET).find(([, t]) => t === m.target)?.[0] ?? "nav") as GlobalKey;
          setSel({ kind: "area", key });
        } else setSel({ kind: "section", id: m.target });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [post, targetOf]);

  // The frame says "ready" once when it starts. If it started before the listener above was
  // attached, that message is gone and the preview would stay "Updating…". So ask once the
  // listener is in place. Any later start of the frame is heard directly.
  useEffect(() => post({ sx: "hello" }), [post]);

  // Outline what is chosen and scroll the preview to it when the choice changes; edits to the
  // chosen section (its label can change with them) only redraw the outline.
  const lastSel = useRef<Selection | null>(null);
  useEffect(() => {
    const moved = lastSel.current !== sel;
    lastSel.current = sel;
    post({ sx: "select", ...targetOf(sel), scroll: moved });
  }, [sel, post, targetOf]);

  // The theme shows at once, before it is saved.
  useEffect(() => {
    if (themeComplete(doc.theme)) post({ sx: "theme", css: themeCssFull(doc.theme) });
  }, [doc.theme, post]);

  useEffect(() => {
    post({ sx: "scheme", value: scheme });
  }, [scheme, post]);

  /* ------------------------------------------------------------ autosave */

  const saveAreas = useCallback(
    async (areas: Area[]) => {
      if (!areas.length) return true;
      setSave({ state: "saving", text: "Saving…" });
      let allOk = true;
      let anySaved = false;
      await Promise.all(
        areas.map(async (a) => {
          const value = areaValue(latest.current, a);
          const fp = fingerprint(value);
          if (a === "theme" && !themeComplete(value as Theme)) {
            allOk = false;
            setAreaErrors((e) => ({ ...e, theme: [{ path: "theme", message: "Every colour needs a 6-digit hex value, e.g. #4f3fd8." }] }));
            return;
          }
          const n = (seq.current[a] = (seq.current[a] ?? 0) + 1);
          try {
            if (a === "page") {
              const r = await savePageDraft(props.page.id, value);
              if (seq.current[a] !== n) return;
              if (r.status === "ok") {
                markSaved("page", fp);
                anySaved = true;
                setPageDirty(r.dirty);
                setProblems(r.problems);
                setAreaErrors((e) => ({ ...e, page: undefined }));
              } else {
                allOk = false;
                setAreaErrors((e) => ({ ...e, page: [{ path: "page", message: r.message }] }));
              }
            } else {
              const r = await saveSiteDraft(a, value);
              if (seq.current[a] !== n) return;
              if (r.status === "ok") {
                markSaved(a, fp);
                anySaved = true;
                setPending((p) => (p.includes(a) ? p : [...p, a]));
                setAreaErrors((e) => ({ ...e, [a]: undefined }));
              } else {
                allOk = false;
                setAreaErrors((e) => ({ ...e, [a]: r.errors ?? [{ path: a, message: r.message }] }));
              }
            }
          } catch {
            allOk = false;
            setAreaErrors((e) => ({ ...e, [a]: [{ path: a, message: "Could not save. Check your connection." }] }));
          }
        }),
      );
      if (anySaved) {
        setFrameBusy(true);
        post({ sx: "refresh" });
      }
      const at = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      setSave(allOk ? { state: "saved", text: `Draft saved ${at}` } : { state: "error", text: "Some changes aren't saved yet. Check the highlighted fields." });
      return allOk;
    },
    [post, props.page.id, markSaved],
  );

  const changed = changedAreas(doc, savedFp);
  const changedKey = changed.join(",") + fingerprint(changed.map((a) => areaValue(doc, a)));
  useEffect(() => {
    if (!changed.length) return;
    const t = setTimeout(() => void saveAreas(changedAreas(latest.current, saved.current)), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [changedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const flush = useCallback(() => saveAreas(changedAreas(latest.current, saved.current)), [saveAreas]);
  const unsaved = changed.length > 0 || save.state === "saving";

  /** Starts the editor again from the server (after discard or unpublish); nothing is left to save. */
  const leaving = useRef(false);
  const reload = useCallback(() => {
    leaving.current = true;
    window.location.reload();
  }, []);

  // Unsaved-changes guard: closing the tab or reloading while an edit is still on its way.
  useEffect(() => {
    if (!unsaved) return;
    const onBefore = (e: BeforeUnloadEvent) => {
      if (leaving.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBefore);
    return () => window.removeEventListener("beforeunload", onBefore);
  }, [unsaved]);

  /** Leaves the editor (or switches page) once every edit is saved. */
  const go = useCallback(
    async (href: string) => {
      if (changedAreas(latest.current, saved.current).length && !(await flush())) {
        const leave = await confirmDialog({
          title: "Some changes couldn't be saved.",
          body: "Leave anyway and lose them?",
          confirmLabel: "Leave anyway",
          tone: "danger",
        });
        if (!leave) return;
      }
      router.push(href);
    },
    [flush, router],
  );

  /* ------------------------------------------------------------ undo / redo keys */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        dispatch({ type: "undo" });
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        dispatch({ type: "redo" });
      } else if (k === "s") {
        e.preventDefault();
        void flush();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flush]);

  /* ------------------------------------------------------------ publish, restore */
  const toPublish = [...(pageDirty ? [doc.page.title || "This page"] : []), ...pending.map((k) => DRAFT_LABELS[k])];

  const publish = () =>
    startBusy(async () => {
      if (!(await flush())) {
        setNotice({ tone: "error", text: "Some changes aren't saved yet, so nothing was published. Check the highlighted fields." });
        setDialog(null);
        return;
      }
      const r = await publishEditor(props.page.id);
      setDialog(null);
      if (r.status === "ok") {
        setPageDirty(false);
        setPending([]);
        setNotice({ tone: "ok", text: r.message });
        router.refresh();
      } else {
        if (r.problems) setProblems(r.problems.map((p) => ({ ...p, type: doc.page.sections.find((s) => s.id === p.id)?.type ?? "" })));
        setNotice({ tone: "error", text: r.message });
      }
    });

  const restore = (revisionId: string) =>
    startBusy(async () => {
      await flush();
      const r = await restoreToDraft(revisionId, props.page.id);
      setDialog(null);
      if (r.status !== "ok") {
        setNotice({ tone: "error", text: r.message });
        return;
      }
      let next = latest.current;
      if (r.page) {
        next = withArea(next, "page", r.page);
        markSaved("page", fingerprint(r.page));
        setPageDirty(true);
      }
      if (r.area) {
        next = withArea(next, r.area.key, r.area.value);
        markSaved(r.area.key, fingerprint(r.area.value));
        setPending((p) => (p.includes(r.area!.key) ? p : [...p, r.area!.key]));
      }
      commit(next);
      setNotice({ tone: "ok", text: r.message });
      setFrameBusy(true);
      post({ sx: "refresh" });
      router.refresh();
    });

  /* ------------------------------------------------------------ preview sizing */
  const stage = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ w: 1000, h: 700 });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setStageSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // On a phone the preview is the phone layout at full width (the size buttons are hidden there).
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const shown: Device = narrow ? "phone" : device;
  const pad = narrow ? 0 : 32;
  const dw = narrow ? Math.max(320, Math.round(stageSize.w)) : DEVICES[shown].w;
  const scale = Math.min(1, (stageSize.w - pad) / dw);
  const frameH = Math.max(320, (stageSize.h - pad) / scale);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.tone === "ok" ? 5000 : 9000);
    return () => clearTimeout(t);
  }, [notice]);

  const choose = (s: Selection | null) => {
    setSel(s);
    if (s) setView("edit");
  };

  const errorsFor = (a: Area) => errorMap(areaErrors[a]);

  return (
    <div className="se" data-view={view} data-detail={sel ? "true" : "false"} data-unsaved={unsaved ? "true" : "false"}>
      <header className="se-top">
        <button type="button" className="se-back" onClick={() => void go("/admin")} aria-label="Back to the owner console" title="Back to the owner console">
          <Icon d={I.back} />
        </button>
        <PageSwitcher pages={props.pages} current={props.page} panel={panel} go={go} onNew={() => setDialog("new")} />
        <p className="se-status" role="status" aria-live="polite" data-save-state={save.state}>
          {save.state === "saving" ? <span className="se-spin" aria-hidden="true" /> : null}
          {save.text}
        </p>
        <div className="se-tools">
          <div className="se-seg" role="group" aria-label="Undo and redo">
            <button type="button" onClick={() => dispatch({ type: "undo" })} disabled={!hist.past.length} aria-label="Undo" title="Undo (⌘Z)">
              <Icon d={I.undo} />
            </button>
            <button type="button" onClick={() => dispatch({ type: "redo" })} disabled={!hist.future.length} aria-label="Redo" title="Redo (⇧⌘Z)">
              <Icon d={I.redo} />
            </button>
          </div>
          <div className="se-seg se-devices" role="group" aria-label="Preview size">
            {(Object.keys(DEVICES) as Device[]).map((d) => (
              <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} aria-label={DEVICES[d].label} title={DEVICES[d].label}>
                <Icon d={I[d]} />
              </button>
            ))}
          </div>
          <button
            type="button"
            className="se-ib se-scheme"
            aria-pressed={scheme === "dark"}
            onClick={() => setScheme((s) => (s === "dark" ? "light" : "dark"))}
            aria-label="Preview in dark mode"
            title="Preview in dark mode"
          >
            <Icon d={scheme === "dark" ? I.moon : I.sun} />
          </button>
          <button type="button" className="btn bs a-btn a-btn-sm se-hide-sm" onClick={() => setDialog("history")}>
            History
          </button>
          <a className="btn bs a-btn a-btn-sm se-hide-sm" href={props.page.path} target="_blank" rel="noopener">
            View live
          </a>
          <button
            type="button"
            className="btn bp a-btn a-btn-sm se-publish"
            data-testid="publish"
            disabled={busy || !toPublish.length}
            onClick={() => setDialog("publish")}
            title={toPublish.length ? `Unpublished: ${toPublish.join(", ")}` : "Everything is live"}
          >
            {busy ? "Working…" : "Publish"}
            {toPublish.length ? <span className="se-count">{toPublish.length}</span> : null}
          </button>
        </div>
      </header>

      {notice ? (
        <p className="se-notice" data-tone={notice.tone} role="alert">
          {notice.text}
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
            <Icon d={I.close} />
          </button>
        </p>
      ) : null}

      <div className="se-body">
        <nav className="se-rail" aria-label="Edit">
          {(
            [
              ["page", "Page", I.sections],
              ["theme", "Theme", I.theme],
              ["texts", "Texts", I.texts],
              ["site", "Site", I.site],
              ["testimonials", "Quotes", I.quote],
            ] as const
          ).map(([p, label, icon]) => (
            <button
              key={p}
              type="button"
              aria-pressed={panel === p}
              onClick={() => {
                setPanel(p);
                setSel(p === "theme" ? { kind: "theme", group: "light" } : p === "texts" ? { kind: "texts", group: props.stringDefs[0]?.group ?? "" } : p === "site" ? { kind: "area", key: "nav" } : null);
                if (p === "theme") setScheme("light");
              }}
            >
              <Icon d={icon} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <Navigator
          panel={panel}
          doc={doc}
          sel={sel}
          choose={choose}
          commit={commit}
          slug={props.page.slug}
          problems={problems}
          stringDefs={props.stringDefs}
          pending={pending}
          areaErrors={areaErrors}
          setScheme={setScheme}
          testimonials={props.testimonials}
          onTestimonialsChanged={() => post({ sx: "refresh" })}
        />

        <main className="se-stage" aria-label="Preview" ref={stage}>
          <div className="se-frame-wrap" style={{ width: dw * scale, height: frameH * scale }} data-device={shown}>
            <iframe
              ref={frame}
              title="Live preview of your draft"
              src={`/api/cms/draft?slug=${encodeURIComponent(props.page.slug)}&view=editor`}
              style={{ width: dw, height: frameH, transform: `scale(${scale})` }}
              data-testid="preview"
            />
          </div>
          <p className="se-frame-note" aria-live="polite" data-busy={frameBusy ? "true" : "false"}>
            {frameBusy ? "Updating the preview…" : `${DEVICES[shown].label} preview${scale < 1 ? `, shown at ${Math.round(scale * 100)}%` : ""}`}
          </p>
        </main>

        <Inspector
          sel={sel}
          doc={doc}
          commit={commit}
          choose={choose}
          page={props.page}
          problems={problems}
          errorsFor={errorsFor}
          stringDefs={props.stringDefs}
          go={go}
          reload={reload}
          notify={setNotice}
          openTestimonials={() => {
            setPanel("testimonials");
            setSel(null);
          }}
        />
      </div>

      <nav className="se-mobile-tabs" aria-label="Editor view">
        <button type="button" aria-pressed={view === "edit"} onClick={() => setView("edit")}>
          Edit
        </button>
        <button type="button" aria-pressed={view === "preview"} onClick={() => setView("preview")}>
          Preview
        </button>
      </nav>

      <PublishDialog open={dialog === "publish"} items={toPublish} busy={busy} onClose={() => setDialog(null)} onPublish={publish} />
      <HistoryDialog open={dialog === "history"} items={props.history} busy={busy} onClose={() => setDialog(null)} onRestore={restore} />
      <NewPageDialog open={dialog === "new"} onClose={() => setDialog(null)} go={go} />
    </div>
  );
}

function PageSwitcher({
  pages,
  current,
  panel,
  go,
  onNew,
}: {
  pages: EditorProps["pages"];
  current: EditorProps["page"];
  panel: Panel;
  go: (href: string) => Promise<void>;
  onNew: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const me = pages.find((p) => p.id === current.id);
  const groups = [
    { label: "Site pages", items: pages.filter((p) => p.kind === "system") },
    { label: "Your pages", items: pages.filter((p) => p.kind === "custom") },
  ];
  return (
    <div className="se-switch" ref={ref}>
      <button type="button" className="se-switch-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        <span className="se-switch-name">{me?.title ?? current.slug}</span>
        <span className="se-switch-path">{current.path}</span>
        <Icon d={I.chevron} size={16} />
      </button>
      {open ? (
        <div className="se-switch-menu" role="menu" aria-label="Edit another page">
          {groups.map((g) =>
            g.items.length ? (
              <div key={g.label} role="group" aria-label={g.label}>
                <p className="se-switch-h">{g.label}</p>
                {g.items.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="menuitem"
                    aria-current={p.id === current.id ? "page" : undefined}
                    onClick={() => {
                      setOpen(false);
                      if (p.id !== current.id) void go(`/admin/editor?page=${encodeURIComponent(p.slug)}${panel === "page" ? "" : `&panel=${panel}`}`);
                    }}
                  >
                    <span>{p.title}</span>
                    <span className="se-switch-meta">
                      {p.unpublished ? <span className="se-dot" title="Unpublished changes" aria-label="Unpublished changes" /> : null}
                      {p.path}
                    </span>
                  </button>
                ))}
              </div>
            ) : null,
          )}
          <button
            type="button"
            role="menuitem"
            className="se-switch-new"
            onClick={() => {
              setOpen(false);
              onNew();
            }}
          >
            <Icon d={I.plus} size={16} /> New page
          </button>
          <Link className="se-switch-all" href="/admin/pages" role="menuitem">
            All pages
          </Link>
        </div>
      ) : null}
    </div>
  );
}
