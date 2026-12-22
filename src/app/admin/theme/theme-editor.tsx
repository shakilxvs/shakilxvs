"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { resetGlobal, restoreGlobalRevision, saveTheme, type GlobalSaveResult } from "@/modules/site/admin-actions";
import { contrastIssues, DEFAULT_THEME, FONT_OPTIONS, fontFamily, PALETTE_KEYS, type FontKey, type PaletteKey, type Theme } from "@/modules/site/theme";

const HEX = /^#[0-9a-fA-F]{6}$/;

export function ThemeEditor({
  version,
  initial,
  custom,
  revisions,
}: {
  /** Latest revision id: when a save, reset or restore lands, the edits start again from `initial`. */
  version: string;
  initial: Theme;
  custom: boolean;
  revisions: { id: string; note: string; at: string }[];
}) {
  const router = useRouter();
  const [t, setT] = useState<Theme>(initial);
  const [mode, setMode] = useState<"light" | "dark">("light");
  const [result, setResult] = useState<GlobalSaveResult | null>(null);
  // Reset the edits in place rather than remounting on a new key: the action's refreshed page can
  // arrive before `run` resumes, and a remount would drop the "Theme saved" / "Back to the
  // default." message with the old instance.
  const [synced, setSynced] = useState(version);
  if (synced !== version) {
    setSynced(version);
    setT(initial);
  }
  const [pending, start] = useTransition();
  const valid = PALETTE_KEYS.every(([k]) => HEX.test(t.light[k]) && HEX.test(t.dark[k]));
  const issues = useMemo(() => (valid ? contrastIssues(t) : []), [t, valid]);
  const run = (fn: () => Promise<GlobalSaveResult>) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      if (r.status === "ok") router.refresh();
    });
  const setColor = (k: PaletteKey, v: string) => setT((x) => ({ ...x, [mode]: { ...x[mode], [k]: v } }));
  const p = t[mode];
  const preview = {
    "--bg": p.bg,
    "--surface": p.surface,
    "--ink": p.ink,
    "--ink2": p.ink2,
    "--line": p.line,
    "--accent": p.accent,
    "--accent-ink": p.accentInk,
    "--accent-soft": p.accentSoft,
    "--deep": p.deep,
    "--on-deep": p.onDeep,
    "--on-deep2": p.onDeep2,
    "--lilac": p.lilac,
  } as React.CSSProperties;

  return (
    <div className="a-editor">
      <div className="a-stack">
        <section className="a-card" aria-labelledby="th-col">
          <div className="a-card-h">
            <h2 id="th-col">Colours</h2>
            <div role="tablist" aria-label="Palette" style={{ display: "flex", gap: 6 }}>
              {(["light", "dark"] as const).map((m) => (
                <button key={m} type="button" role="tab" aria-selected={mode === m} className={`btn a-btn a-btn-sm ${mode === m ? "bp" : "bs"}`} onClick={() => setMode(m)}>
                  {m === "light" ? "Light" : "Dark"}
                </button>
              ))}
            </div>
          </div>
          <div className="a-card-b a-fields" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(230px,1fr))", gap: 12 }}>
            {PALETTE_KEYS.map(([k, , label]) => (
              <label key={k} className="field" style={{ fontSize: 14 }}>
                {label}
                <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input type="color" aria-label={`${label} picker`} value={HEX.test(p[k]) ? p[k] : "#000000"} onChange={(e) => setColor(k, e.target.value)} />
                  <input
                    className="input"
                    data-theme-key={`${mode}.${k}`}
                    value={p[k]}
                    maxLength={7}
                    aria-invalid={HEX.test(p[k]) ? undefined : true}
                    onChange={(e) => setColor(k, e.target.value.trim())}
                  />
                </span>
              </label>
            ))}
          </div>
        </section>
        <section className="a-card" aria-labelledby="th-type">
          <div className="a-card-h">
            <h2 id="th-type">Type and shape</h2>
          </div>
          <div className="a-card-b a-fields">
            <div className="a-row2">
              {(["display", "body"] as const).map((slot) => (
                <label key={slot} className="field">
                  {slot === "display" ? "Heading font" : "Body font"}
                  <select className="input" value={t.fonts[slot]} onChange={(e) => setT((x) => ({ ...x, fonts: { ...x.fonts, [slot]: e.target.value as FontKey } }))}>
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <label className="field">
              Heading size ({Math.round(t.typeScale * 100)}%)
              <input type="range" min={0.8} max={1.25} step={0.05} value={t.typeScale} onChange={(e) => setT((x) => ({ ...x, typeScale: Number(e.target.value) }))} />
            </label>
            <div className="a-row2">
              {(["r1", "r2", "r3", "r4"] as const).map((r, i) => (
                <label key={r} className="field" style={{ fontSize: 14 }}>
                  {["Small", "Medium", "Large", "Extra large"][i]} corner radius (px)
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={64}
                    value={t.radius[r]}
                    onChange={(e) => setT((x) => ({ ...x, radius: { ...x.radius, [r]: Number(e.target.value) } }))}
                  />
                </label>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="a-stack">
        <section className="a-card" aria-labelledby="th-prev">
          <div className="a-card-h">
            <h2 id="th-prev">Preview ({mode})</h2>
          </div>
          <div
            data-testid="theme-preview"
            style={{ ...preview, background: "var(--bg)", color: "var(--ink)", padding: 20, borderRadius: t.radius.r3, fontFamily: fontFamily(t.fonts.body) }}
          >
            <p style={{ fontFamily: fontFamily(t.fonts.display), fontWeight: 700, fontSize: 30 * t.typeScale, lineHeight: 1.1, margin: "0 0 8px", letterSpacing: "-0.03em" }}>
              Software, stores and brands.
            </p>
            <p style={{ color: "var(--ink2)", margin: "0 0 14px" }}>
              Secondary text with a <a style={{ color: "var(--accent)" }}>link</a>.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
              <span style={{ background: "var(--accent)", color: "var(--accent-ink)", padding: "10px 18px", borderRadius: 999, fontWeight: 700 }}>Start a project</span>
              <span style={{ background: "var(--accent-soft)", color: "var(--ink)", padding: "10px 18px", borderRadius: 999, fontWeight: 600 }}>Soft button</span>
            </div>
            <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: t.radius.r2, padding: 14, marginBottom: 14 }}>A card on the page.</div>
            <div style={{ background: "var(--deep)", color: "var(--on-deep)", borderRadius: t.radius.r2, padding: 14 }}>
              Dark band <span style={{ color: "var(--on-deep2)" }}>with secondary text</span> and a <span style={{ color: "var(--lilac)" }}>highlight</span>.
            </div>
          </div>
        </section>
        <section className="a-card" aria-labelledby="th-a11y">
          <div className="a-card-h">
            <h2 id="th-a11y">Contrast check</h2>
          </div>
          <div className="a-card-b" data-testid="contrast">
            {!valid ? (
              <p className="a-err">Every colour needs a 6-digit hex value, e.g. #4f3fd8.</p>
            ) : issues.length ? (
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {issues.map((i) => (
                  <li key={`${i.mode}-${i.label}`} className="a-err">
                    {i.mode === "light" ? "Light" : "Dark"}: {i.label} is {i.ratio}:1 (WCAG AA needs {i.min}:1).
                  </li>
                ))}
              </ul>
            ) : (
              <p className="a-hint">Every text and background pair passes WCAG AA.</p>
            )}
          </div>
        </section>
        <section className="a-card" aria-label="Save">
          <div className="a-card-b" style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
            {issues.length ? <p className="a-hint">You can still save, but some text will be hard to read.</p> : null}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn bp a-btn" disabled={pending || !valid} onClick={() => run(() => saveTheme(t))}>
                {pending ? "Saving…" : "Save theme"}
              </button>
              <button type="button" className="btn bs a-btn" disabled={pending} onClick={() => setT(DEFAULT_THEME)}>
                Load defaults
              </button>
              {custom ? (
                <button type="button" className="btn bs a-btn" disabled={pending} onClick={() => confirm("Reset the site to the default theme?") && run(() => resetGlobal("theme"))}>
                  Reset to default
                </button>
              ) : null}
            </div>
            {result ? (
              <p role="alert" className={result.status === "ok" ? "a-hint" : "a-err"}>
                {result.message}
              </p>
            ) : null}
          </div>
        </section>
        <section className="a-card" aria-label="Revisions">
          <div className="a-card-h">
            <h2>Revisions</h2>
          </div>
          <div className="a-card-b">
            {revisions.length ? (
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {revisions.map((r) => (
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
    </div>
  );
}
