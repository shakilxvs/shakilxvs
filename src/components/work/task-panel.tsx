import Link from "next/link";
import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { canRemoveComment, canWriteBusiness, type Viewer } from "@/modules/work/access";
import { addCommentAction, deleteTaskAction, removeAttachmentAction, removeCommentAction, setAssigneesAction } from "@/modules/work/actions";
import { ACCEPT, attachmentKind, fmtBytes } from "@/modules/work/attachments";
import { LIMITS } from "@/modules/work/constants";
import { fmtDay } from "@/modules/work/dates";
import type { TaskDetail } from "@/modules/work/queries";
import { sanitizeDescription } from "@/modules/work/text";
import { Avatar, fmtWhen, PriorityPill, TaskStatusPill } from "./bits";
import { StatusControl, Uploader } from "./client";

/** The task detail panel: facts, description, status, people, files, comments, notes, history. */
export function TaskPanel({ d, viewer, closeHref, editHref, today, uploads }: { d: TaskDetail; viewer: Viewer; closeHref: string; editHref: string; today: string; uploads: boolean }) {
  const { task, business } = d;
  const write = canWriteBusiness(viewer, business);
  const late = task.status !== "done" && !!task.deadline && task.deadline < today;
  const category = d.categories.find((c) => c.id === task.categoryId);
  const back = closeHref;
  return (
    <aside className="a-card w-panel" aria-label="Task details">
      <div className="a-card-h">
        <h2 style={{ fontSize: 18, overflowWrap: "anywhere" }}>{task.title}</h2>
        <Link className="a-icon-btn" href={closeHref} aria-label="Close task">
          ✕
        </Link>
      </div>

      <section className="a-card-b">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <TaskStatusPill status={task.status} late={late} />
          <PriorityPill priority={task.priority} />
          {business.archivedAt ? <span className="a-pill">Archived (read-only)</span> : null}
          {!write && !business.archivedAt ? <span className="a-pill">Read-only</span> : null}
        </div>
        <dl className="w-facts">
          <dt>Business</dt>
          <dd>{business.name}</dd>
          <dt>Category</dt>
          <dd>{category ? category.name : "None"}</dd>
          <dt>Created</dt>
          <dd>{fmtDay(task.createdDate)}</dd>
          <dt>Start</dt>
          <dd>{task.startDate ? fmtDay(task.startDate) : "Not set"}</dd>
          <dt>Deadline</dt>
          <dd className={late ? "w-late" : undefined}>{task.deadline ? fmtDay(task.deadline) : "No deadline"}</dd>
          {task.completedAt ? (
            <>
              <dt>Completed</dt>
              <dd>{fmtWhen(task.completedAt)}</dd>
            </>
          ) : null}
        </dl>
        {write ? (
          <p style={{ margin: "14px 0 0", display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link className="btn bs a-btn a-btn-sm" href={editHref}>
              Edit task
            </Link>
          </p>
        ) : null}
      </section>

      <section className="a-card-b">
        <h3>Description</h3>
        {task.description ? <div className="w-desc" dangerouslySetInnerHTML={{ __html: sanitizeDescription(task.description) }} /> : <p className="a-hint">No description.</p>}
        {task.completionNote ? (
          <p className="a-banner" data-tone="ok" style={{ margin: "12px 0 0" }}>
            <strong>Completion note.</strong> {task.completionNote}
          </p>
        ) : null}
      </section>

      {write ? (
        <section className="a-card-b">
          <h3>Status</h3>
          <StatusControl taskId={task.id} status={task.status} note={task.completionNote} />
        </section>
      ) : null}

      <section className="a-card-b">
        <h3>Assigned</h3>
        {d.assignees.length ? (
          <div className="w-people" style={{ marginBottom: 10 }}>
            {d.assignees.map((p) => (
              <span key={p.id} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Avatar name={p.name || p.email} />
                <span>{p.name || p.email}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className="a-hint">Nobody yet.</p>
        )}
        {write ? (
          <EditorForm action={setAssigneesAction} aria-label="Assign people">
            <input type="hidden" name="taskId" value={task.id} />
            <fieldset style={{ border: 0, padding: 0, margin: "0 0 10px", display: "grid", gap: 6 }}>
              <legend className="a-hint">Who is on this task</legend>
              {d.assignable.map((u) => (
                <label key={u.id} className="a-check">
                  <input type="checkbox" name="userId" value={u.id} defaultChecked={d.assignees.some((a) => a.id === u.id)} /> {u.name || u.email}
                </label>
              ))}
            </fieldset>
            <SubmitButton intent="assign" variant="bs">
              Save assignees
            </SubmitButton>
          </EditorForm>
        ) : null}
      </section>

      <section className="a-card-b">
        <h3>Attachments</h3>
        {d.attachments.length ? (
          <ul className="w-files">
            {d.attachments.map((f) => {
              const kind = attachmentKind(f.fileName);
              const url = `/api/work/attachments/${f.id}`;
              return (
                <li key={f.id} className="w-file">
                  {kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element -- private signed redirect, not optimisable
                    <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="w-ext" aria-hidden="true">
                      {f.fileName.split(".").pop()?.slice(0, 4)}
                    </span>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {f.fileName}
                    </a>
                    <div className="a-hint">
                      {fmtBytes(f.sizeBytes)} · <a href={`${url}?download=1`}>Download</a>
                    </div>
                  </div>
                  {write ? (
                    <EditorForm action={removeAttachmentAction} aria-label={`Remove ${f.fileName}`}>
                      <input type="hidden" name="id" value={f.id} />
                      <SubmitButton intent="remove" variant="bs" confirm={`Remove ${f.fileName}? The file is deleted from storage.`}>
                        Remove
                      </SubmitButton>
                    </EditorForm>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="a-hint">No files.</p>
        )}
        {write ? uploads ? <Uploader taskId={task.id} accept={ACCEPT} left={LIMITS.attachmentsPerTask - d.attachments.length} /> : <p className="a-hint">File uploads need the Cloudinary API key and secret.</p> : null}
      </section>

      <section className="a-card-b">
        <h3>Comments</h3>
        {d.comments.filter((c) => !c.deletedAt).length ? (
          <div>
            {d.comments
              .filter((c) => !c.deletedAt)
              .map((c) => (
                <article key={c.id} className="w-comment">
                  <header>
                    <strong>{c.authorName}</strong>
                    <time dateTime={c.createdAt.toISOString()}>{fmtWhen(c.createdAt)}</time>
                  </header>
                  <p>{c.body}</p>
                  {canRemoveComment(viewer, c.authorId) && !business.archivedAt ? (
                    <EditorForm action={removeCommentAction} aria-label="Remove comment">
                      <input type="hidden" name="id" value={c.id} />
                      <SubmitButton intent="remove" variant="bs" confirm="Remove this comment?">
                        Remove
                      </SubmitButton>
                    </EditorForm>
                  ) : null}
                </article>
              ))}
          </div>
        ) : (
          <p className="a-hint">No comments yet.</p>
        )}
        {write ? (
          <EditorForm action={addCommentAction} aria-label="Add a comment">
            <input type="hidden" name="taskId" value={task.id} />
            <div className="field" style={{ marginTop: 10 }}>
              <label htmlFor="w-comment">Add a comment</label>
              <textarea id="w-comment" className="input" name="body" rows={3} maxLength={LIMITS.comment} required />
            </div>
            <div style={{ marginTop: 8 }}>
              <SubmitButton intent="comment">Post comment</SubmitButton>
            </div>
          </EditorForm>
        ) : null}
      </section>

      {d.showNotes && task.notes ? (
        <section className="a-card-b">
          <h3>Private notes</h3>
          <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{task.notes}</p>
        </section>
      ) : null}

      <section className="a-card-b">
        <h3>History</h3>
        {d.history.length ? (
          <ol className="w-history">
            {d.history.map((h) => (
              <li key={h.id}>
                <time dateTime={h.createdAt.toISOString()}>{fmtWhen(h.createdAt)}</time>
                <strong>{h.actorDisplayName}</strong> {h.title}
              </li>
            ))}
          </ol>
        ) : (
          <p className="a-hint">No history yet.</p>
        )}
      </section>

      {write ? (
        <section className="a-card-b">
          <EditorForm action={deleteTaskAction} aria-label="Delete task">
            <input type="hidden" name="taskId" value={task.id} />
            <input type="hidden" name="back" value={back} />
            <SubmitButton intent="delete" variant="bs" confirm={`Delete “${task.title}”? Its files are removed from storage too. This can't be undone.`}>
              Delete task
            </SubmitButton>
          </EditorForm>
        </section>
      ) : null}
    </aside>
  );
}
