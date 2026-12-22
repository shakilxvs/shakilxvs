"use client";

import { confirmDialog } from "@/components/admin/controls/confirm";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { TestimonialRow } from "@/modules/showcase/admin";
import type { TestimonialAction } from "@/modules/showcase/admin-schema";
import { deleteTestimonial, moveTestimonial, saveTestimonial, setTestimonial, setTestimonialLink } from "@/modules/showcase/admin-actions";
import { EMPTY_TESTIMONIAL, TESTIMONIAL_FIELDS, type TestimonialForm } from "@/modules/showcase/testimonial-fields";
import { errorMap, FieldsEditor } from "./fields-editor";
import m from "./testimonials-manager.module.css";

type Props = {
  rows: TestimonialRow[];
  /** The request link's secret, "" when off. */
  link: string;
  /** Site origin for the shareable link, e.g. https://shakilxvs.com. */
  origin: string;
  /** Called after any change lands (the site editor refreshes its preview). */
  onChanged?: () => void;
};

const STATUS_LABEL = { published: "On the site", draft: "Hidden", archived: "Archived" } as const;

function byline(r: TestimonialRow) {
  return [r.role, r.company].filter(Boolean).join(", ") || r.project;
}

function toForm(r: TestimonialRow): TestimonialForm {
  return {
    quote: r.quote,
    name: r.name,
    role: r.role,
    company: r.company,
    photo: r.photo,
    logo: r.logo,
    rating: r.rating ? String(r.rating) : "",
    sourceUrl: r.sourceUrl,
    project: r.project,
    country: r.country,
  };
}

/**
 * Every testimonial in one place: add, edit, order, publish or hide, feature, archive, restore,
 * delete, approve what clients sent in, and the shareable request link. Used by the site editor
 * (Testimonials panel) and /admin/testimonials. Never for invented words: each form says so.
 */
export function TestimonialsManager({ rows, link, origin, onChanged }: Props) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [editing, setEditing] = useState<{ id: string | null; value: TestimonialForm } | null>(null);
  const [errors, setErrors] = useState<{ path: string; message: string }[]>([]);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [token, setToken] = useState(link);
  const [copied, setCopied] = useState(false);

  const done = (text?: string) => {
    if (text) setMessage({ tone: "ok", text });
    router.refresh();
    onChanged?.();
  };
  const act = (id: string, action: TestimonialAction, text: string) =>
    start(async () => {
      await setTestimonial(id, action);
      done(text);
    });
  const move = (id: string, dir: "up" | "down") =>
    start(async () => {
      await moveTestimonial(id, dir);
      done();
    });
  const remove = async (r: TestimonialRow) => {
    if (!(await confirmDialog({ title: `Delete the testimonial from ${r.name} for good?`, body: "This can't be undone. Archive keeps it instead.", confirmLabel: "Delete", tone: "danger" }))) return;
    start(async () => {
      await deleteTestimonial(r.id);
      done(`Deleted the testimonial from ${r.name}.`);
    });
  };
  const save = () => {
    if (!editing) return;
    start(async () => {
      const r = await saveTestimonial(editing.id, editing.value);
      if (!r.ok) {
        setErrors(r.errors ?? []);
        setMessage({ tone: "error", text: r.message });
        return;
      }
      setErrors([]);
      setEditing(null);
      done(editing.id ? "Saved." : "Added. It is hidden until you publish it.");
    });
  };
  const linkTo = (mode: "on" | "new" | "off") =>
    start(async () => {
      const t = await setTestimonialLink(mode);
      setToken(t);
      setCopied(false);
      setMessage({ tone: "ok", text: mode === "off" ? "The request link is off." : mode === "new" ? "Made a new link. The old one no longer works." : "The request link is on." });
      router.refresh();
    });

  const url = token ? `${origin}/testimonial/${token}` : "";
  const pending = rows.filter((r) => r.pending);
  const active = rows.filter((r) => !r.pending && r.status !== "archived");
  const archived = rows.filter((r) => !r.pending && r.status === "archived");

  return (
    <div className={m.root} data-busy={busy ? "true" : undefined}>
      <div className={m.bar}>
        <button
          type="button"
          className="btn bp a-btn a-btn-sm"
          onClick={() => {
            setErrors([]);
            setEditing({ id: null, value: EMPTY_TESTIMONIAL });
          }}
        >
          Add testimonial
        </button>
      </div>
      {message ? (
        <p className={m.msg} data-tone={message.tone} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </p>
      ) : null}

      <section className={m.box} aria-labelledby="tm-link-h">
        <h3 id="tm-link-h" className={m.h}>
          Ask a client
        </h3>
        {token ? (
          <>
            <p className={m.p}>Send this link to a client. What they write waits here for you to approve; nothing goes on the site before that.</p>
            <div className={m.linkRow}>
              <input className={`input ${m.linkInput}`} readOnly value={url} aria-label="Request link" data-testid="request-link" onFocus={(e) => e.currentTarget.select()} />
              <button
                type="button"
                className="btn bs a-btn a-btn-sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(url).then(() => setCopied(true));
                }}
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <div className={m.row}>
              <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => linkTo("new")}>
                New link
              </button>
              <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => linkTo("off")}>
                Turn off
              </button>
            </div>
          </>
        ) : (
          <>
            <p className={m.p}>A private link a client can use to write a testimonial. It is off now.</p>
            <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => linkTo("on")}>
              Turn on the link
            </button>
          </>
        )}
      </section>

      {pending.length ? (
        <section aria-labelledby="tm-pending-h">
          <h3 id="tm-pending-h" className={m.h}>
            Waiting for you ({pending.length})
          </h3>
          <ul className={m.list}>
            {pending.map((r) => (
              <li key={r.id} className={m.card} data-testid="testimonial-pending">
                <Summary r={r} />
                {r.contactEmail ? <p className={m.meta}>Sent by {r.contactEmail} (private)</p> : null}
                {r.publicConsent ? null : <p className={m.meta}>Private feedback: they didn&apos;t allow it on the site, so it can&apos;t be published.</p>}
                <div className={m.row}>
                  {r.publicConsent ? (
                    <button type="button" className="btn bp a-btn a-btn-sm" disabled={busy} onClick={() => act(r.id, "approve", `Published the testimonial from ${r.name}.`)}>
                      Approve and publish<span className="sr-only"> {r.name}</span>
                    </button>
                  ) : (
                    <button type="button" className="btn bp a-btn a-btn-sm" disabled={busy} onClick={() => act(r.id, "approve", `Kept the feedback from ${r.name}; it stays off the site.`)}>
                      Keep as private feedback<span className="sr-only"> {r.name}</span>
                    </button>
                  )}
                  <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => setEditing({ id: r.id, value: toForm(r) })}>
                    Edit<span className="sr-only"> {r.name}</span>
                  </button>
                  <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => act(r.id, "decline", `Declined; it is in Archived.`)}>
                    Decline<span className="sr-only"> {r.name}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="tm-list-h">
        <h3 id="tm-list-h" className={m.h}>
          Testimonials ({active.length})
        </h3>
        {active.length ? (
          <ul className={m.list}>
            {active.map((r, i) => (
              <li key={r.id} className={m.card} data-testid="testimonial-row">
                <Summary r={r} />
                <div className={m.row}>
                  <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => setEditing({ id: r.id, value: toForm(r) })}>
                    Edit<span className="sr-only"> {r.name}</span>
                  </button>
                  {r.status === "published" ? (
                    <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => act(r.id, "unpublish", `Hid the testimonial from ${r.name}.`)}>
                      Hide<span className="sr-only"> {r.name}</span>
                    </button>
                  ) : r.publicConsent ? (
                    <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => act(r.id, "publish", `Published the testimonial from ${r.name}.`)}>
                      Publish<span className="sr-only"> {r.name}</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn bs a-btn a-btn-sm"
                    aria-pressed={r.featured}
                    disabled={busy}
                    onClick={() => act(r.id, r.featured ? "unfeature" : "feature", r.featured ? "No longer featured." : `Featured ${r.name}.`)}
                  >
                    Featured<span className="sr-only"> {r.name}</span>
                  </button>
                  <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy || i === 0} onClick={() => move(r.id, "up")} aria-label={`Move ${r.name} up`}>
                    ↑
                  </button>
                  <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy || i === active.length - 1} onClick={() => move(r.id, "down")} aria-label={`Move ${r.name} down`}>
                    ↓
                  </button>
                  <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => act(r.id, "archive", `Archived the testimonial from ${r.name}.`)}>
                    Archive<span className="sr-only"> {r.name}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className={m.p}>None yet. Add one a client gave you, or turn on the request link and send it to a client.</p>
        )}
      </section>

      {archived.length ? (
        <details className={m.archived}>
          <summary>Archived ({archived.length})</summary>
          <ul className={m.list}>
            {archived.map((r) => (
              <li key={r.id} className={m.card} data-testid="testimonial-archived">
                <Summary r={r} />
                <div className={m.row}>
                  <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => act(r.id, "restore", `Restored; it is hidden until you publish it.`)}>
                    Restore<span className="sr-only"> {r.name}</span>
                  </button>
                  <button type="button" className={`btn bs a-btn a-btn-sm ${m.danger}`} disabled={busy} onClick={() => remove(r)}>
                    Delete<span className="sr-only"> {r.name}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <EditDialog
        editing={editing}
        busy={busy}
        errors={errors}
        onChange={(value) => setEditing((e) => (e ? { ...e, value } : e))}
        onClose={() => setEditing(null)}
        onSave={save}
      />
    </div>
  );
}

function Summary({ r }: { r: TestimonialRow }) {
  return (
    <>
      <p className={m.who}>
        <strong>{r.name}</strong>
        <span className={m.chip} data-status={r.pending ? "pending" : r.status}>
          {r.pending ? "Waiting for you" : STATUS_LABEL[r.status]}
        </span>
        {r.featured ? <span className={m.chip}>Featured</span> : null}
      </p>
      {byline(r) ? <p className={m.meta}>{byline(r)}</p> : null}
      {r.client ? (
        <p className={m.meta}>
          {r.rating ? `${r.rating} of 5 · ` : ""}From client{" "}
          <a href={`/admin/clients/${r.client.id}`}>
            {r.client.company || r.client.name}
          </a>
          {r.publicConsent ? "" : " · Private feedback"}
        </p>
      ) : null}
      <p className={m.quote}>{r.quote}</p>
    </>
  );
}

function EditDialog({
  editing,
  busy,
  errors,
  onChange,
  onClose,
  onSave,
}: {
  editing: { id: string | null; value: TestimonialForm } | null;
  busy: boolean;
  errors: { path: string; message: string }[];
  onChange: (v: TestimonialForm) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = editing !== null;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const title = editing?.id ? "Edit testimonial" : "Add testimonial";
  return (
    <dialog ref={ref} className={m.dialog} aria-label={title} onClose={onClose}>
      {editing ? (
        <form
          method="dialog"
          className={m.dialogIn}
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <h2 className={m.dialogH}>{title}</h2>
          <p className={m.p}>Only real words from a real client, with their permission to show them.</p>
          <FieldsEditor fields={TESTIMONIAL_FIELDS} value={editing.value as unknown as Record<string, unknown>} onChange={(v) => onChange(v as unknown as TestimonialForm)} errors={errorMap(errors, "t")} path="t" />
          <div className={m.dialogActions}>
            <button type="button" className="btn bs a-btn a-btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn bp a-btn a-btn-sm" disabled={busy} data-testid="testimonial-save">
              {busy ? "Saving…" : editing.id ? "Save" : "Add"}
            </button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
