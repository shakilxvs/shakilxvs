"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { errorMap, FieldsEditor } from "@/components/admin/cms/fields-editor";
import { resetGlobal, restoreGlobalRevision, saveGlobal, type GlobalSaveResult } from "@/modules/site/admin-actions";
import { GLOBALS, type GlobalKey } from "@/modules/site/globals";

type G = {
  key: GlobalKey;
  label: string;
  value: Record<string, unknown>;
  custom: boolean;
  revisions: { id: string; note: string; at: string }[];
};

export function SiteEditor({ globals }: { globals: G[] }) {
  const [tab, setTab] = useState<GlobalKey>(globals[0].key);
  const g = globals.find((x) => x.key === tab)!;
  return (
    <>
      <div role="tablist" aria-label="Site settings" className="a-filters" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {globals.map((x) => (
          <button
            key={x.key}
            role="tab"
            type="button"
            aria-selected={x.key === tab}
            className={`btn a-btn a-btn-sm ${x.key === tab ? "bp" : "bs"}`}
            onClick={() => setTab(x.key)}
          >
            {x.label}
          </button>
        ))}
      </div>
      <GlobalForm key={g.key} g={g} version={`${JSON.stringify(g.value).length}-${g.revisions[0]?.id ?? ""}`} />
    </>
  );
}

function GlobalForm({ g, version }: { g: G; version: string }) {
  const router = useRouter();
  const [value, setValue] = useState(g.value);
  const [result, setResult] = useState<GlobalSaveResult | null>(null);
  // Start again from the stored value when a save, reset or restore lands, in place: a remount
  // on a new key could arrive before `run` resumes and drop the result message.
  const [synced, setSynced] = useState(version);
  if (synced !== version) {
    setSynced(version);
    setValue(g.value);
  }
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<GlobalSaveResult>) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      if (r.status === "ok") router.refresh();
    });
  const errors = result?.status === "error" ? errorMap(result.errors) : {};
  return (
    <div className="a-editor">
      <section className="a-card" aria-label={g.label}>
        <div className="a-card-b">
          <FieldsEditor fields={GLOBALS[g.key].fields} value={value} onChange={setValue} errors={errors} />
          {result ? (
            <p role="alert" className={result.status === "ok" ? "a-hint" : "a-err"} style={{ marginTop: 12 }}>
              {result.message}
            </p>
          ) : null}
          <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
            <button type="button" className="btn bp a-btn" disabled={pending} onClick={() => run(() => saveGlobal(g.key, value))}>
              {pending ? "Saving…" : "Save"}
            </button>
            {g.custom ? (
              <button
                type="button"
                className="btn bs a-btn"
                disabled={pending}
                onClick={() => confirm(`Reset ${g.label.toLowerCase()} to the built-in default?`) && run(() => resetGlobal(g.key))}
              >
                Reset to default
              </button>
            ) : null}
          </div>
        </div>
      </section>
      <section className="a-card" aria-label="Revisions">
        <div className="a-card-h">
          <h2>Revisions</h2>
        </div>
        <div className="a-card-b">
          {g.revisions.length ? (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {g.revisions.map((r) => (
                <li key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0" }}>
                  <span>
                    {r.note} <span className="a-hint">{r.at}</span>
                  </span>
                  <button type="button" className="btn bs a-btn a-btn-sm" disabled={pending} onClick={() => run(() => restoreGlobalRevision(r.id))}>
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="a-hint">Each save is kept here (the last 20).</p>
          )}
        </div>
      </section>
    </div>
  );
}
