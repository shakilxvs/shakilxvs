"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { saveStrings, type GlobalSaveResult } from "@/modules/site/admin-actions";

type Row = { key: string; group: string; hint?: string; def: string; value: string };

export function StringsEditor({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.key, r.value])));
  const [result, setResult] = useState<GlobalSaveResult | null>(null);
  const [pending, start] = useTransition();
  const changed = rows.filter((r) => (values[r.key] ?? "") !== r.value);
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return rows;
    return rows.filter((r) => [r.key, r.group, r.def, values[r.key] ?? ""].some((s) => s.toLowerCase().includes(n)));
  }, [q, rows, values]);
  const groups = [...new Set(shown.map((r) => r.group))];
  return (
    <div className="a-stack">
      <div className="a-filters" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <input
          type="search"
          className="input"
          placeholder="Search texts"
          aria-label="Search texts"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ maxWidth: 360 }}
        />
        <button
          type="button"
          className="btn bp a-btn"
          disabled={pending || !changed.length}
          onClick={() =>
            start(async () => {
              const r = await saveStrings(Object.fromEntries(changed.map((c) => [c.key, values[c.key] ?? ""])));
              setResult(r);
              if (r.status === "ok") router.refresh();
            })
          }
        >
          {pending ? "Saving…" : changed.length ? `Save ${changed.length} change${changed.length === 1 ? "" : "s"}` : "Saved"}
        </button>
        {result ? (
          <span role="status" className={result.status === "ok" ? "a-hint" : "a-err"}>
            {result.message}
          </span>
        ) : null}
      </div>
      {groups.map((g) => (
        <section key={g} className="a-card" aria-label={g}>
          <div className="a-card-h">
            <h2>{g}</h2>
          </div>
          <div className="a-card-b a-fields">
            {shown
              .filter((r) => r.group === g)
              .map((r) => (
                <label key={r.key} className="field">
                  <span>
                    {r.def} <code className="a-hint">{r.key}</code>
                  </span>
                  {r.hint ? <span className="a-hint">{r.hint}</span> : null}
                  <input
                    className="input"
                    data-string-key={r.key}
                    value={values[r.key] ?? ""}
                    placeholder={r.def}
                    maxLength={600}
                    onChange={(e) => setValues((v) => ({ ...v, [r.key]: e.target.value }))}
                  />
                </label>
              ))}
          </div>
        </section>
      ))}
      {!shown.length ? <p className="a-hint">No text matches “{q}”.</p> : null}
    </div>
  );
}
