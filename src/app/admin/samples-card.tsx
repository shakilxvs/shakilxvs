"use client";

import { confirmThenSubmit } from "@/components/admin/controls/confirm";
import Link from "next/link";
import { EditorForm, useFormPending } from "@/components/admin/form/editor-form";
import { removeAllSamplesAction } from "@/modules/samples/admin-actions";

function RemoveButton({ total }: { total: number }) {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      className="btn bs a-btn"
      disabled={pending}
      onClick={confirmThenSubmit({
        title: `Take all ${total} sample ${total === 1 ? "item" : "items"} off the site?`,
        body: "Nothing is deleted: posts, roles and products are archived, sample people are hidden.",
        confirmLabel: "Remove samples",
        tone: "default",
      })}
    >
      {pending ? "Working…" : "Remove all samples"}
    </button>
  );
}

/** Dashboard card: how many samples the live site shows, and the one-click way to remove them. */
export function SamplesCard({ live, total, showSamples }: { live: number; total: number; showSamples: boolean }) {
  return (
    <section className="a-card" aria-labelledby="samples-h">
      <div className="a-card-h">
        <h2 id="samples-h">Sample content</h2>
        <Link href="/admin/settings" className="a-hint">
          Settings
        </Link>
      </div>
      <div className="a-card-b">
        <p style={{ margin: "0 0 12px" }} data-testid="samples-live">
          {showSamples
            ? `${live} ${live === 1 ? "sample" : "samples"} on the live site.`
            : `Sample content is off: ${total} ${total === 1 ? "sample is" : "samples are"} hidden from the live site.`}
        </p>
        <p className="a-hint" style={{ margin: "0 0 16px" }}>
          Samples are marked “Sample” in each list. Use Replace on a row to swap in your own, or remove them all at once.
        </p>
        {total ? (
          <EditorForm action={removeAllSamplesAction} aria-label="Remove all samples">
            <RemoveButton total={total} />
          </EditorForm>
        ) : null}
      </div>
    </section>
  );
}
