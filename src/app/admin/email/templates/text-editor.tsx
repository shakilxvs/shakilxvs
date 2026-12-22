"use client";

import { useEffect, useRef, useState } from "react";
import { confirmThenSubmit } from "@/components/admin/controls/confirm";
import { EditorForm, useFormPending } from "@/components/admin/form/editor-form";
import { TextArea, TextField } from "@/components/admin/form/fields";
import { Toggle } from "@/components/admin/controls/toggle";
import { previewDoc } from "@/modules/email/preview";
import { previewEmailText, saveEmailText } from "@/modules/email/text-actions";

export type TextFieldDef = { key: string; label: string; hint?: string; multiline?: boolean; kind?: "switch"; def: string; value: string };

/**
 * An on/off line of the shared footer. The switch itself has no name: a hidden field sends
 * "on" or "off", so turning it off is stored (an unticked checkbox would send nothing).
 */
function FooterSwitch({ f, onChange }: { f: TextFieldDef; onChange: () => void }) {
  const [on, setOn] = useState(f.value !== "off");
  return (
    <>
      <Toggle
        label={f.label}
        hint={f.hint}
        checked={on}
        onChange={(v) => {
          setOn(v);
          onChange();
        }}
      />
      <input type="hidden" name={`copy.${f.key}`} value={on ? "on" : "off"} />
    </>
  );
}

function Buttons({ changed }: { changed: boolean }) {
  const pending = useFormPending();
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button type="submit" name="intent" value="save" className="btn bp a-btn" disabled={pending}>
        {pending ? "Saving…" : "Save text"}
      </button>
      <button
        type="submit"
        name="intent"
        value="reset"
        className="btn bs a-btn"
        disabled={pending || !changed}
        onClick={confirmThenSubmit({
          title: "Go back to the built-in text for this email?",
          body: "Your wording for it is removed.",
          confirmLabel: "Use the built-in text",
          tone: "danger",
        })}
      >
        Use the built-in text
      </button>
    </div>
  );
}

/**
 * The words of one system email, with a live preview: every change re-renders the email with
 * the sample content (nothing is stored until "Save text").
 */
export function EmailTextEditor({
  target,
  title,
  fields,
  vars,
  initialSubject,
  initialHtml,
  scheme,
  device,
  saved,
  version,
}: {
  target: string;
  title: string;
  fields: TextFieldDef[];
  vars: readonly string[];
  initialSubject: string;
  initialHtml: string;
  scheme: "light" | "dark";
  device: "desktop" | "mobile";
  /** Some text differs from the built-in words. */
  saved: boolean;
  /**
   * Changes when the saved text changes (a save or a reset). The fields remount with the new
   * values; the form itself stays, so its "Text saved" message is kept.
   */
  version: string;
}) {
  const form = useRef<HTMLFormElement | null>(null);
  const switches = fields.filter((f) => f.kind === "switch");
  const words = fields.filter((f) => f.kind !== "switch");
  const [subject, setSubject] = useState(initialSubject);
  const [html, setHtml] = useState(initialHtml);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  // After a save or reset, show what the server rendered from the stored text.
  const [shown, setShown] = useState(version);
  if (shown !== version) {
    setShown(version);
    setSubject(initialSubject);
    setHtml(initialHtml);
    setDirty(false);
  }

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  function refresh() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const el = form.current;
      if (!el) return;
      const n = ++seq.current;
      const r = await previewEmailText(new FormData(el));
      if (n !== seq.current) return;
      if (r.ok) {
        setSubject(r.subject);
        setHtml(r.html);
        setError("");
      } else setError(r.message);
    }, 350);
  }

  return (
    <div className="a-stack" style={{ gap: 0 }}>
      <dl className="e-meta">
        <dt>Subject</dt>
        <dd data-testid="email-subject">{subject}</dd>
      </dl>
      <div className="e-canvas ec-canvas" data-scheme={scheme} data-device={device}>
        <iframe
          className="e-frame ec-frame"
          title={`${title} preview, ${scheme} mode`}
          data-testid="email-preview"
          sandbox=""
          srcDoc={previewDoc(html, scheme, device)}
          referrerPolicy="no-referrer"
        />
      </div>
      <div className="a-card-b" style={{ borderTop: "1px solid var(--line)" }}>
        <h3 style={{ margin: "0 0 4px", fontSize: 15 }}>Text</h3>
        <p className="a-hint" style={{ margin: "0 0 14px" }}>
          The preview follows what you type. {vars.length ? <>Fill-ins you can use: {vars.map((v) => `{${v}}`).join(", ")}. </> : null}
          Leave a blank line between paragraphs. An empty box keeps the built-in text.
        </p>
        {error ? (
          <p className="a-banner" data-tone="error" role="alert">
            {error}
          </p>
        ) : null}
        <EditorForm action={saveEmailText} aria-label={`Text of ${title}`} id={`email-text-${target}`}>
          <input type="hidden" name="template" value={target} />
          <div
            key={version}
            className="a-fields"
            ref={(el) => {
              form.current = el?.closest("form") ?? form.current;
            }}
            onInput={() => {
              setDirty(true);
              refresh();
            }}
          >
            {switches.length ? (
              <fieldset style={{ border: 0, padding: 0, margin: "0 0 8px", display: "grid", gap: 10, minWidth: 0 }}>
                <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>Show in the footer</legend>
                <p className="a-hint" style={{ margin: "0 0 8px" }}>
                  Turn a line off to leave it out of every email. The website keeps it. The company name, site link, Privacy and the
                  line saying why someone gets the email always stay.
                </p>
                {switches.map((f) => (
                  <FooterSwitch
                    key={f.key}
                    f={f}
                    onChange={() => {
                      setDirty(true);
                      refresh();
                    }}
                  />
                ))}
              </fieldset>
            ) : null}
            {words.map((f) =>
              f.multiline ? (
                <TextArea key={f.key} name={`copy.${f.key}`} label={f.label} hint={f.hint} defaultValue={f.value} rows={Math.min(6, Math.max(2, Math.ceil(f.value.length / 70)))} />
              ) : (
                <TextField key={f.key} name={`copy.${f.key}`} label={f.label} hint={f.hint} defaultValue={f.value} maxLength={2000} />
              ),
            )}
          </div>
          <Buttons changed={saved || dirty} />
        </EditorForm>
      </div>
    </div>
  );
}
