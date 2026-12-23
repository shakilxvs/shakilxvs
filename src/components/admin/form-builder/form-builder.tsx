"use client";

import { confirmDialog } from "@/components/admin/controls/confirm";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { ApplicationForm } from "@/components/careers/application-form";
import type { FieldType } from "@/lib/db/schema";
import type { ActionState } from "@/modules/admin/state";
import { CONDITION_SOURCES, MAX_FIELDS, describeCondition, fieldWidth, isChoice, keyFromLabel, takesAnswer, type FormFieldDef } from "@/modules/recruitment/form-schema";
import { FORM_TEMPLATES } from "@/modules/recruitment/form-templates";
import { FieldSettings, type Row } from "./field-settings";
import { KINDS, KIND_GROUPS, cardTitle, kindById, kindLabel, kindOf, starter } from "./field-types";

export type BuilderField = {
  id?: string;
  key: string;
  type: FieldType;
  label: string;
  help: string;
  required: boolean;
  options: string[];
  config: FormFieldDef["config"];
};

/** Another form to copy questions from (another role's, or one in the library). */
/** A form to start from: a saved template, or another role's form. */
export type CopySource = { id: string; kind?: "template" | "role"; label: string; fields: BuilderField[] };

const uid = () => Math.random().toString(36).slice(2, 10);
const RESERVED = new Set(["name", "email", "consent"]);

function toRows(fields: BuilderField[], autoKey = false, stable = false): Row[] {
  // The first render runs on the server too: random ids there would not match the browser's.
  return fields.map((f, i) => ({ ...f, config: { ...f.config }, options: [...f.options], uid: stable ? `s${i}` : uid(), autoKey }));
}

/** A key from the label, unique in the form (the server applies the same rule). */
function uniqueKey(label: string, rows: Row[], self: string) {
  let base = keyFromLabel(label);
  if (RESERVED.has(base)) base = `${base}-2`;
  let key = base;
  for (let n = 2; rows.some((r) => r.uid !== self && r.key === key); n++) key = `${base.slice(0, 36)}-${n}`;
  return key;
}

/** The questions as saved (and as the preview shows them). */
function serialize(rows: Row[]): BuilderField[] {
  return rows.map((r) => ({
    ...(r.id ? { id: r.id } : {}),
    key: r.key,
    type: r.type,
    label: r.label.trim(),
    help: r.help.trim(),
    required: takesAnswer(r.type) ? r.required : false,
    options: isChoice(r.type) ? r.options.map((o) => o.trim()).filter(Boolean) : [],
    config: Object.fromEntries(Object.entries(r.config).filter(([, v]) => v !== undefined && v !== "" && !(typeof v === "number" && Number.isNaN(v)))),
  }));
}

/** Problems that would stop a save, per question uid. */
function problems(rows: Row[]): Map<string, string> {
  const out = new Map<string, string>();
  rows.forEach((r, i) => {
    if (r.type === "note" ? !r.help.trim() : !r.label.trim()) out.set(r.uid, r.type === "section" ? "Add a heading." : r.type === "note" ? "Write the text." : "Add the question.");
    else if (isChoice(r.type) && r.options.filter((o) => o.trim()).length < 2) out.set(r.uid, "Add at least two choices.");
    else if (r.config.showIf) {
      const j = rows.findIndex((x) => x.key === r.config.showIf!.field);
      if (j < 0 || j >= i || !CONDITION_SOURCES.includes(rows[j].type)) out.set(r.uid, "Its condition points at a question below it, or one that is gone.");
    }
  });
  return out;
}

/** Pointer drag on a handle: the card follows the pointer and the others make room. */
function useDrag(listRef: React.RefObject<HTMLOListElement | null>, onDrop: (from: number, to: number) => void) {
  type Drag = { from: number; over: number; dy: number; h: number };
  const [drag, setDragState] = useState<Drag | null>(null);
  const live = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => {
    live.current = d;
    setDragState(d);
  };
  const start = useRef<{ y: number; mids: number[]; from: number; h: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLElement>, index: number) => {
    if (e.button !== 0) return;
    const items = Array.from(listRef.current?.children ?? []) as HTMLElement[];
    const rects = items.map((el) => el.getBoundingClientRect());
    const gap = rects.length > 1 ? rects[1].top - rects[0].bottom : 12;
    start.current = { y: e.clientY, mids: rects.map((r) => r.top + r.height / 2), from: index, h: rects[index].height + gap };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ from: index, over: index, dy: 0, h: rects[index].height + gap });
  };
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const s = start.current;
    if (!s) return;
    const dy = e.clientY - s.y;
    const y = s.mids[s.from] + dy;
    let over = s.from;
    for (let i = 0; i < s.mids.length; i++) {
      if (i < s.from && y < s.mids[i]) {
        over = i;
        break;
      }
      if (i > s.from && y > s.mids[i]) over = i;
    }
    setDrag({ from: s.from, over, dy, h: s.h });
  };
  const onPointerUp = () => {
    const d = live.current;
    start.current = null;
    setDrag(null);
    if (d && d.over !== d.from) onDrop(d.from, d.over);
  };
  /** Shift for each card while dragging. */
  const offset = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dy;
    if (drag.from < drag.over && i > drag.from && i <= drag.over) return -drag.h;
    if (drag.from > drag.over && i >= drag.over && i < drag.from) return drag.h;
    return 0;
  };
  return { drag, offset, handle: (index: number) => ({ onPointerDown: (e: React.PointerEvent<HTMLElement>) => onPointerDown(e, index), onPointerMove, onPointerUp, onPointerCancel: onPointerUp }) };
}

function Icon({ d, className = "fb-i" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d={d} />
    </svg>
  );
}

/**
 * The application form builder: questions as cards you drag (or move with the keyboard) into
 * order, each with its settings, a palette of field types, templates, copying from another
 * role, and a live preview of exactly what applicants see. Saved as one payload; the server
 * checks it again (formDefSchema).
 */
/**
 * Keeps the sticky preview's bottom just above the save bar at every scroll position. CSS alone
 * sizes it for its stuck place at the top, so before it sticks (on load) its lower part sat under
 * the bar and below the fold, cutting the form mid-field. Writes --fb-avail on the preview.
 */
function usePreviewFit(preview: React.RefObject<HTMLElement | null>, bar: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = preview.current;
    if (!el) return;
    let frame = 0;
    const fit = () => {
      frame = 0;
      const top = Math.max(el.getBoundingClientRect().top, 88);
      // The bar's stuck place, not where it is now: near the page's end it scrolls up with the
      // content, and following it there would shrink the preview, which moves the bar again.
      const barH = bar.current?.offsetHeight ?? 0;
      el.style.setProperty("--fb-avail", `${Math.max(240, Math.floor(window.innerHeight - barH - 16 - top))}px`);
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(fit);
    };
    fit();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    const ro = new ResizeObserver(queue);
    ro.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      ro.disconnect();
    };
  }, [preview, bar]);
}

export function FormBuilder({
  fields,
  onSave,
  sources = [],
  role,
  labels,
  extraDirty = false,
  onSaved,
  notice,
  onSaveTemplate,
  staged,
}: {
  fields: BuilderField[];
  onSave?: (fields: BuilderField[]) => Promise<ActionState>;
  sources?: CopySource[];
  role: string;
  labels?: Partial<Record<string, string>>;
  /** Unsaved changes outside the questions (a library form's name). */
  extraDirty?: boolean;
  onSaved?: (result: ActionState) => void;
  /** A save result to show on mount: the builder remounts when a save gives the role its own form. */
  notice?: ActionState;
  /** Saves the questions on screen as a new reusable template. */
  onSaveTemplate?: (name: string, fields: BuilderField[]) => Promise<ActionState>;
  /**
   * The questions are saved with something else (a role not saved yet): the builder reports
   * every change and shows that thing's own save buttons instead of Save form.
   */
  staged?: { onChange: (fields: BuilderField[]) => void; actions: React.ReactNode; note: string };
}) {
  const router = useRouter();
  const id = useId();
  const [rows, setRows] = useState<Row[]>(() => toRows(fields, false, true));
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState<"build" | "preview">("build");
  const [phone, setPhone] = useState(false);
  const [state, setState] = useState<ActionState>(() => notice ?? { status: "idle" });
  const [said, setSaid] = useState("");
  const [naming, setNaming] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(() => JSON.stringify(serialize(rows)));
  const listRef = useRef<HTMLOListElement>(null);
  const labelRef = useRef<HTMLInputElement>(null);
  const banner = useRef<HTMLDivElement>(null);

  const current = useMemo(() => serialize(rows), [rows]);
  const dirty = extraDirty || JSON.stringify(current) !== saved;
  const issues = useMemo(() => problems(rows), [rows]);
  const report = staged?.onChange;
  useEffect(() => {
    report?.(current);
  }, [current, report]);

  // A builder remounted after a save takes focus back to its banner, where the old one left it.
  const carried = useRef(Boolean(notice));
  useEffect(() => {
    if (carried.current) banner.current?.focus();
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const update = useCallback((uidOf: string, patch: Partial<Row>) => {
    setRows((list) => {
      const row = list.find((r) => r.uid === uidOf);
      if (!row) return list;
      const next = { ...row, ...patch };
      if (next.autoKey && patch.label !== undefined) next.key = uniqueKey(next.label || "question", list, row.uid);
      const renamed = next.key !== row.key ? [row.key, next.key] : null;
      return list.map((r) => {
        if (r.uid === uidOf) return next;
        // Conditions follow a question whose key changed.
        if (renamed && r.config.showIf?.field === renamed[0]) return { ...r, config: { ...r.config, showIf: { ...r.config.showIf, field: renamed[1] } } };
        return r;
      });
    });
  }, []);

  const move = useCallback((from: number, to: number) => {
    setRows((list) => {
      if (to < 0 || to >= list.length || from === to) return list;
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
    setSaid(`Moved to position ${to + 1}.`);
  }, []);
  const { drag, offset, handle } = useDrag(listRef, move);

  const add = (kindId: string) => {
    if (rows.length >= MAX_FIELDS) return;
    const fresh = starter(kindId);
    const kind = kindById(kindId);
    const row: Row = { uid: uid(), key: "", autoKey: true, type: fresh.type, label: fresh.label, help: "", required: false, options: fresh.options, config: fresh.config };
    row.key = uniqueKey(kind.label, rows, row.uid);
    setRows((list) => [...list, row]);
    setOpen(row.uid);
    setAdding(false);
    setSaid(`${kind.label} added at the end.`);
    requestAnimationFrame(() => {
      document.getElementById(`fb-card-${row.uid}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      labelRef.current?.focus({ preventScroll: true });
    });
  };

  const duplicate = (i: number) => {
    const src = rows[i];
    const copy: Row = { ...src, uid: uid(), id: undefined, autoKey: true, label: `${src.label} (copy)`, options: [...src.options], config: { ...src.config } };
    copy.key = uniqueKey(copy.label, rows, copy.uid);
    setRows((list) => [...list.slice(0, i + 1), copy, ...list.slice(i + 1)]);
    setOpen(copy.uid);
    setSaid(`${src.label || "Question"} duplicated.`);
  };

  const remove = async (i: number) => {
    const r = rows[i];
    const dependents = rows.filter((x) => x.config.showIf?.field === r.key);
    const ask = dependents.length
      ? `Delete “${r.label || "this question"}”? ${dependents.map((d) => `“${d.label}”`).join(", ")} ${dependents.length === 1 ? "depends" : "depend"} on it and will always show.`
      : `Delete “${r.label || "this question"}”?`;
    if (!(await confirmDialog({ title: ask, confirmLabel: "Delete", tone: "danger" }))) return;
    setRows((list) =>
      list
        .filter((x) => x.uid !== r.uid)
        .map((x) => (x.config.showIf?.field === r.key ? { ...x, config: { ...x.config, showIf: undefined } } : x)),
    );
    setSaid(`${r.label || "Question"} deleted.`);
  };

  const replaceWith = async (next: BuilderField[], what: string) => {
    if (rows.length && !(await confirmDialog({ title: `Replace the ${rows.length} question${rows.length === 1 ? "" : "s"} here with ${what}?`, body: "Nothing is saved until you save.", confirmLabel: "Replace" }))) return;
    setRows(toRows(next.map((f) => ({ ...f, id: undefined }))));
    setOpen(null);
    setSaid(`Questions replaced with ${what}.`);
  };

  const save = () => {
    if (blocked() || !onSave) return;
    start(async () => {
      const res = await onSave(current);
      setState(res);
      if (res.status === "ok") {
        setSaved(JSON.stringify(current));
        setRows((list) => list.map((r) => ({ ...r, autoKey: false })));
        onSaved?.(res);
        router.refresh();
      }
      requestAnimationFrame(() => banner.current?.focus());
    });
  };

  /** The first question that needs a look, opened and scrolled to; false when all are fine. */
  const blocked = () => {
    if (!issues.size) return false;
    const first = rows.find((r) => issues.has(r.uid))!;
    setOpen(first.uid);
    setState({ status: "error", message: `${issues.size} question${issues.size === 1 ? " needs" : "s need"} a look before saving.` });
    requestAnimationFrame(() => document.getElementById(`fb-card-${first.uid}`)?.scrollIntoView({ block: "center" }));
    return true;
  };

  const saveTemplate = () => {
    if (naming === null || !onSaveTemplate) return;
    if (!naming.trim()) {
      nameRef.current?.focus();
      return;
    }
    if (blocked()) return;
    start(async () => {
      const res = await onSaveTemplate(naming.trim(), current);
      setState(res);
      if (res.status === "ok") {
        setNaming(null);
        router.refresh();
      }
      requestAnimationFrame(() => banner.current?.focus());
    });
  };

  const discard = async () => {
    if (!(await confirmDialog("Discard your changes to this form?"))) return;
    setRows(toRows(JSON.parse(saved) as BuilderField[]));
    setOpen(null);
    setState({ status: "idle" });
  };

  const previewFields: FormFieldDef[] = current.map((f) => ({ ...f, label: f.label || cardTitle(f) }));
  const previewRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  usePreviewFit(previewRef, barRef);

  return (
    <div className="fb" data-view={view}>
      <div className="seg fb-switch" role="tablist" aria-label="Builder view">
        {(["build", "preview"] as const).map((v) => (
          <button key={v} type="button" role="tab" className="sg" aria-selected={view === v} onClick={() => setView(v)}>
            {v === "build" ? "Build" : "Preview"}
          </button>
        ))}
      </div>

      <div className="fb-build">
        <div ref={banner} tabIndex={-1} role={state.status === "error" ? "alert" : "status"} className="fb-banner">
          {state.status !== "idle" ? (
            <p className="a-banner" data-tone={state.status === "ok" ? "ok" : "error"} style={{ margin: 0 }}>
              {state.message}
            </p>
          ) : null}
        </div>

        <div className="fb-tools">
          <label htmlFor={`${id}-start`} className="fb-tools-l">
            Start from
          </label>
          <select
            id={`${id}-start`}
            className="input"
            value=""
            onChange={(e) => {
              const v = e.target.value;
              e.target.value = "";
              const tpl = FORM_TEMPLATES.find((t) => `t:${t.id}` === v);
              if (tpl) return replaceWith(tpl.fields, `the ${tpl.name} template`);
              const src = sources.find((s) => `s:${s.id}` === v);
              if (src) replaceWith(src.fields, src.kind === "template" ? `the ${src.label} template` : `the questions from ${src.label}`);
            }}
          >
            <option value="">A template or another role…</option>
            <optgroup label="Built-in templates">
              {FORM_TEMPLATES.map((t) => (
                <option key={t.id} value={`t:${t.id}`}>
                  {t.name}: {t.description}
                </option>
              ))}
            </optgroup>
            {[
              { kind: "template", label: "Your templates" },
              { kind: "role", label: "Copy another role’s form" },
            ].map((g) => {
              const list = sources.filter((s) => (s.kind ?? "role") === g.kind);
              return list.length ? (
                <optgroup key={g.kind} label={g.label}>
                  {list.map((s) => (
                    <option key={s.id} value={`s:${s.id}`}>
                      {s.label} ({s.fields.length} question{s.fields.length === 1 ? "" : "s"})
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </select>
          {onSaveTemplate && naming === null ? (
            <button
              type="button"
              className="btn bs a-btn a-btn-sm fb-tpl-btn"
              disabled={!rows.length}
              title={rows.length ? undefined : "Add a question first"}
              onClick={() => {
                setNaming(role && role !== "this role" ? role : "");
                requestAnimationFrame(() => nameRef.current?.select());
              }}
            >
              Save as template
            </button>
          ) : null}
        </div>

        {onSaveTemplate && naming !== null ? (
          <div className="fb-tpl" role="group" aria-label="Save as a template">
            <label htmlFor={`${id}-tpl`} className="fb-tools-l">
              Template name
            </label>
            <input
              ref={nameRef}
              id={`${id}-tpl`}
              className="input"
              value={naming}
              maxLength={120}
              placeholder="e.g. Marketing roles"
              aria-describedby={`${id}-tpl-h`}
              onChange={(e) => setNaming(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  saveTemplate();
                }
                if (e.key === "Escape") setNaming(null);
              }}
            />
            <p id={`${id}-tpl-h`} className="a-hint">
              Saves a copy of these {rows.length} question{rows.length === 1 ? "" : "s"}. Any role can start from it; changing it later never changes a role.
            </p>
            <div className="fb-tpl-acts">
              <button type="button" className="btn bp a-btn a-btn-sm" disabled={pending} aria-disabled={!naming.trim() || undefined} onClick={saveTemplate}>
                {pending ? "Saving…" : "Save template"}
              </button>
              <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setNaming(null)}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        <div className="fb-fixed" aria-label="Always asked first">
          <Icon d="M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />
          <span>
            <strong>Full name</strong> and <strong>Email</strong> are always asked first.
          </span>
        </div>

        {rows.length ? (
          <ol ref={listRef} className="fb-list" aria-label="Questions" data-dragging={drag ? "" : undefined}>
            {rows.map((r, i) => {
              const expanded = open === r.uid;
              const issue = issues.get(r.uid);
              const src = r.config.showIf ? rows.find((x) => x.key === r.config.showIf!.field) : undefined;
              const meta = [
                kindLabel(r),
                takesAnswer(r.type) && r.required ? "Required" : null,
                takesAnswer(r.type) && fieldWidth(r) === "half" ? "Half row" : null,
                isChoice(r.type) ? `${r.options.filter((o) => o.trim()).length} choices` : null,
              ].filter(Boolean);
              return (
                <li
                  key={r.uid}
                  id={`fb-card-${r.uid}`}
                  className="fb-card"
                  data-open={expanded || undefined}
                  data-drag={drag?.from === i || undefined}
                  data-invalid={issue ? "" : undefined}
                  data-section={!takesAnswer(r.type) || undefined}
                  style={drag ? { transform: `translateY(${offset(i)}px)` } : undefined}
                >
                  <div className="fb-head">
                    <button
                      type="button"
                      className="fb-handle"
                      aria-label={`Reorder “${cardTitle(r)}”, ${i + 1} of ${rows.length}. Drag, or use the arrow keys.`}
                      {...handle(i)}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                          e.preventDefault();
                          const to = i + (e.key === "ArrowUp" ? -1 : 1);
                          move(i, to);
                          requestAnimationFrame(() => (listRef.current?.children[to]?.querySelector(".fb-handle") as HTMLElement | null)?.focus());
                        }
                      }}
                    >
                      <Icon d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" className="fb-i fb-dots" />
                    </button>
                    <button type="button" className="fb-sum" aria-expanded={expanded} aria-controls={`fb-set-${r.uid}`} onClick={() => setOpen(expanded ? null : r.uid)}>
                      <span className="fb-type" aria-hidden="true">
                        <Icon d={kindOf(r).icon} />
                      </span>
                      <span className="fb-text">
                        <span className="fb-label">{cardTitle(r)}</span>
                        <span className="fb-meta">
                          {meta.join(" · ")}
                          {r.config.showIf ? (
                            <span className="fb-if">
                              <Icon d="M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9" className="fb-i fb-i-sm" />
                              Shows when {describeCondition(r.config.showIf, src)}
                            </span>
                          ) : null}
                        </span>
                        {issue ? <span className="fb-issue">{issue}</span> : null}
                      </span>
                      <Icon d={expanded ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} className="fb-i fb-chev" />
                    </button>
                    <div className="fb-acts">
                      <button type="button" className="a-icon-btn" onClick={() => duplicate(i)} disabled={rows.length >= MAX_FIELDS} aria-label={`Duplicate “${cardTitle(r)}”`} title="Duplicate">
                        <Icon d="M8 8h12v12H8zM4 16V4h12" />
                      </button>
                      <button type="button" className="a-icon-btn fb-del" onClick={() => remove(i)} aria-label={`Delete “${cardTitle(r)}”`} title="Delete">
                        <Icon d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                      </button>
                    </div>
                  </div>
                  {expanded ? (
                    <div id={`fb-set-${r.uid}`} className="fb-body">
                      <FieldSettings row={r} earlier={rows.slice(0, i)} update={(p) => update(r.uid, p)} labelRef={labelRef} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="fb-empty">
            <p>No questions yet. Applicants give their name and email and agree to the privacy notice.</p>
            <p className="a-hint">Add a field below, or start from a template above.</p>
          </div>
        )}

        <div className="fb-add">
          {adding ? (
            <div className="fb-palette" role="group" aria-label="Add a field">
              <div className="fb-palette-h">
                <strong>Add a field</strong>
                <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setAdding(false)}>
                  Cancel
                </button>
              </div>
              {KIND_GROUPS.map((g) => (
                <div key={g} className="fb-group" role="group" aria-label={g}>
                  <p className="fb-group-h" aria-hidden="true">
                    {g}
                  </p>
                  <div className="fb-grid">
                    {KINDS.filter((k) => k.group === g).map((k) => (
                      <button key={k.id} type="button" className="fb-pick" onClick={() => add(k.id)}>
                        <span className="fb-type" aria-hidden="true">
                          <Icon d={k.icon} />
                        </span>
                        <span>
                          <strong>{k.label}</strong>
                          <span className="a-hint">{k.use}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <button type="button" className="fb-add-btn" disabled={rows.length >= MAX_FIELDS} onClick={() => setAdding(true)}>
              <Icon d="M12 5v14M5 12h14" />
              {rows.length >= MAX_FIELDS ? `That's the most questions a form can have (${MAX_FIELDS}).` : "Add a field"}
            </button>
          )}
        </div>

        <div className="fb-fixed">
          <Icon d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
          <span>
            The <strong>privacy notice</strong> checkbox always comes last.
          </span>
        </div>
      </div>

      <aside ref={previewRef} className="fb-preview" aria-label="Preview">
        <div className="fb-preview-h">
          <div>
            <strong>Preview</strong>
            <span className="a-hint">What applicants see. Try the answers: conditions work here too.</span>
          </div>
          <div className="seg" role="group" aria-label="Preview width">
            <button type="button" className="sg" aria-pressed={!phone} onClick={() => setPhone(false)}>
              Wide
            </button>
            <button type="button" className="sg" aria-pressed={phone} onClick={() => setPhone(true)}>
              Phone
            </button>
          </div>
        </div>
        <div className="fb-frame" data-phone={phone || undefined}>
          <ApplicationForm preview fields={previewFields} role={role} uploads labels={labels} />
        </div>
      </aside>

      <div ref={barRef} className="fb-bar" data-dirty={(dirty && !staged) || undefined}>
        <span className="fb-bar-t" aria-live="polite">
          {staged ? (
            <>
              {rows.length} question{rows.length === 1 ? "" : "s"}
              <span className="a-hint"> · {staged.note}</span>
            </>
          ) : (
            <>
              {pending ? "Saving…" : dirty ? "Unsaved changes" : "All changes saved"}
              <span className="a-hint">
                {" "}
                · {rows.length} question{rows.length === 1 ? "" : "s"}
              </span>
            </>
          )}
        </span>
        <span className="sr-only" aria-live="polite">
          {said}
        </span>
        {staged ? (
          staged.actions
        ) : (
          <>
            <button type="button" className="btn bs a-btn" disabled={!dirty || pending} onClick={discard}>
              Discard
            </button>
            <button type="button" className="btn bp a-btn" disabled={!dirty || pending} onClick={save}>
              Save form
            </button>
          </>
        )}
      </div>
    </div>
  );
}
