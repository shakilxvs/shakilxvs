"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { changeStatusAction, registerAttachmentAction, signAttachmentAction } from "@/modules/work/actions";

/**
 * Client pieces of the Work screens: the rich-text editor, the status control (with XVSTask's
 * two confirmations) and direct-to-Cloudinary uploads. Everything else is server-rendered.
 */

const TOOLS: Array<{ cmd: string; label: string; text: string; arg?: string }> = [
  { cmd: "bold", label: "Bold", text: "B" },
  { cmd: "italic", label: "Italic", text: "I" },
  { cmd: "underline", label: "Underline", text: "U" },
  { cmd: "strikeThrough", label: "Strikethrough", text: "S" },
  { cmd: "formatBlock", label: "Heading", text: "H", arg: "h3" },
  { cmd: "insertUnorderedList", label: "Bulleted list", text: "•" },
  { cmd: "insertOrderedList", label: "Numbered list", text: "1." },
  { cmd: "formatBlock", label: "Quote", text: "❝", arg: "blockquote" },
  { cmd: "formatBlock", label: "Code block", text: "</>", arg: "pre" },
  { cmd: "createLink", label: "Link", text: "🔗" },
  { cmd: "removeFormat", label: "Clear formatting", text: "⌫" },
];

/** Formatted description: a contentEditable area mirrored into a hidden input (sanitised on the server). */
export function RichText({ name, label, defaultValue }: { name: string; label: string; defaultValue: string }) {
  const id = useId();
  const area = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState(defaultValue);
  useEffect(() => {
    // Set once: React must not own the editable content (it would reset the caret).
    if (area.current) area.current.innerHTML = defaultValue;
  }, [defaultValue]);
  const sync = () => setHtml(area.current?.innerHTML ?? "");
  const run = (cmd: string, arg?: string) => {
    area.current?.focus();
    if (cmd === "createLink") {
      const url = window.prompt("Link address (https://…)");
      if (!url || !/^(https?:|mailto:)/i.test(url.trim())) return;
      arg = url.trim();
    }
    document.execCommand(cmd, false, arg);
    sync();
  };
  return (
    <div className="field">
      <span id={`${id}-l`} style={{ fontWeight: 600 }}>
        {label}
      </span>
      <div className="w-rte">
        <div className="w-rte-bar" role="toolbar" aria-label="Formatting">
          {TOOLS.map((t) => (
            <button key={t.label} type="button" title={t.label} aria-label={t.label} onMouseDown={(e) => e.preventDefault()} onClick={() => run(t.cmd, t.arg)}>
              {t.text}
            </button>
          ))}
        </div>
        <div ref={area} className="w-rte-area" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-labelledby={`${id}-l`} onInput={sync} onBlur={sync} />
      </div>
      <input type="hidden" name={name} value={html} />
    </div>
  );
}

const STATUS = [
  ["todo", "To do"],
  ["in_progress", "In progress"],
  ["done", "Done"],
] as const;

/** Status change with XVSTask's confirmations: confirm the change, and confirm completion for Done. */
export function StatusControl({ taskId, status, note }: { taskId: string; status: string; note: string | null }) {
  const [next, setNext] = useState(status);
  const id = useId();
  const changing = next !== status;
  return (
    <EditorForm action={changeStatusAction} aria-label="Change status">
      <input type="hidden" name="taskId" value={taskId} />
      <div className="a-fields" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor={`${id}-s`}>Set status</label>
          <select id={`${id}-s`} className="input" name="status" value={next} onChange={(e) => setNext(e.target.value)}>
            {STATUS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        {changing ? (
          <label className="a-check">
            <input type="checkbox" name="confirm" required /> Yes, change the status
          </label>
        ) : (
          <input type="hidden" name="confirm" value="on" />
        )}
        {next === "done" ? (
          <>
            {status !== "done" ? (
              <label className="a-check">
                <input type="checkbox" name="confirmCompletion" required /> The work is finished
              </label>
            ) : null}
            <div className="field">
              <label htmlFor={`${id}-n`}>Completion note (optional)</label>
              <textarea id={`${id}-n`} className="input" name="note" rows={3} maxLength={3000} defaultValue={note ?? ""} />
            </div>
          </>
        ) : null}
        <div>
          <SubmitButton intent="status" variant={changing ? "bp" : "bs"}>
            {changing ? "Save status" : "Save note"}
          </SubmitButton>
        </div>
      </div>
    </EditorForm>
  );
}

/**
 * Direct upload: the server signs a one-file upload, the browser sends the file straight to
 * Cloudinary (never through the app), then the server checks it and attaches it.
 */
export function Uploader({ taskId, accept, left }: { taskId: string; accept: string; left: number }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function upload(files: FileList) {
    setBusy(true);
    setMsg(null);
    let added = 0;
    try {
      for (const file of [...files].slice(0, Math.max(0, left))) {
        const signed = await signAttachmentAction(taskId, { fileName: file.name, size: file.size, mimeType: file.type });
        if (!signed.ok) throw new Error(signed.message);
        const body = new FormData();
        for (const [k, v] of Object.entries(signed.upload.fields)) body.set(k, v);
        body.set("file", file);
        const res = await fetch(signed.upload.url, { method: "POST", body });
        if (!res.ok) throw new Error(`Cloudinary refused ${file.name} (${res.status}).`);
        const reg = await registerAttachmentAction(taskId, {
          publicId: signed.upload.fields.public_id,
          resourceType: signed.upload.url.includes("/raw/upload") ? "raw" : "image",
          fileName: file.name,
          mimeType: file.type,
        });
        if (reg.status === "error") throw new Error(reg.message);
        added++;
      }
      setMsg({ tone: "ok", text: added === 1 ? "File attached." : `${added} files attached.` });
    } catch (err) {
      setMsg({ tone: "error", text: `${added ? `${added} attached. ` : ""}${err instanceof Error ? err.message : "Upload failed."}` });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
      router.refresh();
    }
  }

  return (
    <div>
      <label className="btn bs a-btn" style={{ cursor: busy || left <= 0 ? "not-allowed" : "pointer" }} aria-disabled={busy || left <= 0}>
        {busy ? "Uploading…" : "Add files"}
        <input
          ref={input}
          type="file"
          multiple
          accept={accept}
          disabled={busy || left <= 0}
          onChange={(e) => e.target.files?.length && upload(e.target.files)}
          style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
        />
      </label>
      <p className="a-hint" style={{ margin: "6px 0 0" }}>
        Images, PDF, text and Office files. Up to 10 MB each, {left} more on this task.
      </p>
      <div role="status" aria-live="polite">
        {msg ? (
          <p className="a-banner" data-tone={msg.tone} style={{ margin: "8px 0 0" }}>
            {msg.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}
