"use client";

import { useEffect, useRef, useState } from "react";

export type PreviewResult = { ok: true; html: string; preheader?: string } | { ok: false; message: string };
type Scheme = "light" | "dark";
type Device = "desktop" | "mobile";

/**
 * Live preview of the email as the server renders it, in a sandboxed frame (no scripts, no same
 * origin). Re-renders a moment after the writing stops. The inbox row on top shows how the
 * subject and preview text read in a mail list.
 */
export function PreviewPane({
  render,
  watch,
  subject,
  from = "shakilxvs",
  devices = true,
}: {
  render: (scheme: Scheme, device: Device) => Promise<PreviewResult>;
  /** Anything that should trigger a new render when it changes. */
  watch: string;
  subject?: string;
  from?: string;
  devices?: boolean;
}) {
  const [scheme, setScheme] = useState<Scheme>("light");
  const [device, setDevice] = useState<Device>("desktop");
  const [html, setHtml] = useState("");
  const [preheader, setPreheader] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(true);
  const renderRef = useRef(render);
  useEffect(() => {
    renderRef.current = render;
  }, [render]);

  useEffect(() => {
    let live = true;
    const t = setTimeout(
      () => {
        setBusy(true);
        renderRef
          .current(scheme, device)
          .then((r) => {
            if (!live) return;
            if (r.ok) {
              setHtml(r.html);
              setPreheader(r.preheader ?? "");
              setMsg("");
            } else setMsg(r.message);
          })
          .catch(() => live && setMsg("The preview couldn't be loaded. It updates when you keep writing."))
          .finally(() => live && setBusy(false));
      },
      html ? 600 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- html only decides the first, instant render
  }, [watch, scheme, device]);

  return (
    <section className="ec-prev" aria-label="Live preview">
      <div className="ec-prev-h">
        <h2>Preview</h2>
        <div className="ec-prev-ctl">
          {devices ? (
            <span className="seg ec-seg" role="group" aria-label="Screen size">
              {(["desktop", "mobile"] as const).map((d) => (
                <button key={d} type="button" className="sg" aria-pressed={device === d} onClick={() => setDevice(d)}>
                  {d === "desktop" ? "Desktop" : "Phone"}
                </button>
              ))}
            </span>
          ) : null}
          <span className="seg ec-seg" role="group" aria-label="Colour scheme">
            {(["light", "dark"] as const).map((s) => (
              <button key={s} type="button" className="sg" aria-pressed={scheme === s} onClick={() => setScheme(s)}>
                {s === "light" ? "Light" : "Dark"}
              </button>
            ))}
          </span>
        </div>
      </div>
      {subject !== undefined ? (
        <div className="ec-inbox" aria-label="How it looks in an inbox">
          <span className="ec-inbox-from">{from}</span>
          <span className="ec-inbox-line">
            <strong>{subject || "No subject"}</strong>
            {preheader ? <span> – {preheader}</span> : null}
          </span>
        </div>
      ) : null}
      <div className="e-canvas ec-canvas" data-scheme={scheme} data-device={device} aria-busy={busy}>
        {msg ? (
          <p className="a-banner" data-tone="error" style={{ margin: "0 0 12px" }}>
            {msg}
          </p>
        ) : null}
        {html ? (
          <iframe className="ec-frame" title={`Email preview, ${device === "mobile" ? "phone" : "desktop"}, ${scheme}`} sandbox="" srcDoc={html} />
        ) : (
          <div className="ec-frame ec-frame-empty">Loading the preview…</div>
        )}
      </div>
    </section>
  );
}
