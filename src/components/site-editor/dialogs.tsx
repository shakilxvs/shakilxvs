"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { slugify } from "@/lib/markdown";
import { createPage } from "@/modules/site/admin-actions";
import type { EditorProps } from "./editor";
import { Icon, I } from "./icons";

/** A modal built on <dialog> (focus trap, Escape and the backdrop come from the browser). */
function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="se-dialog"
      data-wide={wide ? "true" : undefined}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="se-dialog-in">
        <header className="se-dialog-h">
          <h2>{title}</h2>
          <button type="button" className="se-ib" onClick={onClose} aria-label="Close">
            <Icon d={I.close} />
          </button>
        </header>
        {open ? children : null}
      </div>
    </dialog>
  );
}

export function PublishDialog({ open, items, busy, onClose, onPublish }: { open: boolean; items: string[]; busy: boolean; onClose: () => void; onPublish: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Publish changes">
      <p className="se-dialog-lead">These go live on shakilxvs.com:</p>
      <ul className="se-publish-list">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <p className="a-hint">Each one is kept in History, so you can bring the current version back.</p>
      <div className="se-dialog-actions">
        <button type="button" className="btn bs a-btn a-btn-sm" onClick={onClose}>
          Keep editing
        </button>
        <button type="button" className="btn bp a-btn a-btn-sm" data-testid="publish-confirm" disabled={busy} onClick={onPublish}>
          {busy ? "Publishing…" : "Publish now"}
        </button>
      </div>
    </Modal>
  );
}

export function HistoryDialog({
  open,
  items,
  busy,
  onClose,
  onRestore,
}: {
  open: boolean;
  items: EditorProps["history"];
  busy: boolean;
  onClose: () => void;
  onRestore: (id: string) => void;
}) {
  const areas = [...new Map(items.map((i) => [i.area, i.label])).entries()];
  const [only, setOnly] = useState<string>("all");
  const shown = only === "all" ? items : items.filter((i) => i.area === only);
  return (
    <Modal open={open} onClose={onClose} title="History" wide>
      <p className="se-dialog-lead">The last 20 saved versions of this page and of each site-wide area. Restoring puts a version into the draft; publish to make it live.</p>
      {items.length ? (
        <>
          <label className="se-history-filter">
            Show
            <select className="input" value={only} onChange={(e) => setOnly(e.target.value)}>
              <option value="all">Everything</option>
              {areas.map(([a, label]) => (
                <option key={a} value={a}>
                  {a === "page" ? `This page (${label})` : label}
                </option>
              ))}
            </select>
          </label>
          <ol className="se-history">
            {shown.map((r) => (
              <li key={r.id}>
                <span className="se-history-what">
                  <strong>{r.area === "page" ? "This page" : r.label}</strong>
                  <span>{r.note}</span>
                </span>
                <time dateTime={r.at}>{r.when}</time>
                <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => onRestore(r.id)}>
                  Restore
                </button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="a-hint">Nothing yet. Each publish adds a version here.</p>
      )}
    </Modal>
  );
}

export function NewPageDialog({ open, onClose, go }: { open: boolean; onClose: () => void; go: (href: string) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [touched, setTouched] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  return (
    <Modal open={open} onClose={onClose} title="New page">
      <form
        className="se-new-page"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await createPage({ title, slug });
            if (r.status === "ok" && r.redirectTo) await go(r.redirectTo);
            else if (r.status === "error") setMsg(r.message);
          });
        }}
      >
        <label className="field">
          Title
          <input
            className="input"
            name="title"
            required
            maxLength={160}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!touched) setSlug(slugify(e.target.value));
            }}
          />
        </label>
        <label className="field">
          Address
          <span className="a-hint">shakilxvs.com/{slug || "…"}</span>
          <input
            className="input"
            name="slug"
            required
            maxLength={60}
            value={slug}
            onChange={(e) => {
              setTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
          />
        </label>
        {msg ? (
          <p role="alert" className="a-err">
            {msg}
          </p>
        ) : null}
        <p className="a-hint">The page starts empty: add sections from the library. It stays off the site until you publish it.</p>
        <div className="se-dialog-actions">
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn bp a-btn a-btn-sm" disabled={pending}>
            {pending ? "Creating…" : "Create page"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
