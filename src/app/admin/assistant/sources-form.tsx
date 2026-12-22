"use client";

import { useState } from "react";
import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { TextArea } from "@/components/admin/form/fields";
import { checkAssistantProvider, saveAssistantSources, type ProviderCheck } from "@/modules/assistant/admin-actions";

export type SourceKind = { kind: string; label: string; used: boolean; pages: { url: string; title: string; used: boolean }[] };

/**
 * What the assistant may answer from: whole content types, then single pages. Unticked items
 * leave the assistant's index (they stay on the site). Pages published later are in by default.
 */
export function AssistantSourcesForm({ kinds, extra, version }: { kinds: SourceKind[]; extra: string[]; version: string }) {
  return (
    <EditorForm action={saveAssistantSources} aria-label="What the assistant can use">
      {/* Remounted with the saved choices after a save; the form stays, so its message is kept. */}
      <div className="a-fields" key={version}>
        <fieldset className="a-fields" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="a-hint" style={{ padding: 0, marginBottom: 6 }}>
            Untick a type to leave all of it out, or open a type and untick single pages.
          </legend>
          {kinds.map((k) => (
            <div key={k.kind} style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <label className="a-check">
                <input type="checkbox" name="use_kind" value={k.kind} defaultChecked={k.used} />
                <span>
                  <strong>{k.label}</strong> <span className="a-hint">({k.pages.length})</span>
                </span>
              </label>
              {k.pages.length ? (
                <details style={{ margin: "6px 0 0 28px" }}>
                  <summary className="a-hint" style={{ cursor: "pointer" }}>
                    Pages in {k.label.toLowerCase()}
                    {k.pages.some((p) => !p.used) ? ` · ${k.pages.filter((p) => !p.used).length} left out` : ""}
                  </summary>
                  <div className="a-stack" style={{ gap: 4, marginTop: 8 }}>
                    {k.pages.map((p) => (
                      <label key={p.url} className="a-check">
                        <input type="hidden" name="listed_url" value={p.url} />
                        <input type="checkbox" name="use_url" value={p.url} defaultChecked={p.used} aria-label={`Use ${p.title} (${p.url})`} />
                        <span>
                          {p.title} <span className="a-hint">{p.url}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </details>
              ) : null}
            </div>
          ))}
        </fieldset>
        <TextArea
          name="extra"
          label="Other paths to leave out"
          hint="One per line. End with /* for everything under a path, e.g. /insights/* keeps the list page but leaves every article out."
          defaultValue={extra.join("\n")}
          rows={3}
        />
        <SubmitButton intent="save">Save what it can use</SubmitButton>
      </div>
    </EditorForm>
  );
}

/** Sends one tiny test request to the configured model and says whether it answered. */
export function ProviderCheckButton({ configured }: { configured: boolean }) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ProviderCheck | null>(null);
  return (
    <div className="a-stack" style={{ gap: 8 }}>
      <div>
        <button
          type="button"
          className="btn bs a-btn a-btn-sm"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            setResult(null);
            try {
              setResult(await checkAssistantProvider());
            } catch {
              setResult({ ok: false, message: "The check could not run. Reload the page and try again." });
            } finally {
              setPending(false);
            }
          }}
        >
          {pending ? "Checking…" : "Check connection"}
        </button>
      </div>
      <p className="a-hint" style={{ margin: 0 }}>
        {configured ? "Sends one tiny request; it uses the provider's free quota, not the daily cap." : "Shows why the model can't be used yet."}
      </p>
      <p role="status" data-testid="provider-check" className={result ? "a-banner" : undefined} data-tone={result ? (result.ok ? "ok" : "error") : undefined} style={{ margin: 0 }}>
        {result?.message ?? ""}
      </p>
    </div>
  );
}
