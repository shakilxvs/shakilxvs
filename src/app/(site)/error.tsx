"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { SYSTEM_COPY } from "@/lib/copy/system";

/** The script's shape (site-chrome ErrorCopy): the edited serverError words plus the email line. */
type Copy = { kicker: string; lines: string[]; lead: string; retry: string; home: string; art?: string; contact?: string; email?: string };

/** Until the layout's copy script is read (server render, early streaming): the built-in words. */
const FALLBACK: Copy = { ...SYSTEM_COPY.siteError, lines: [...SYSTEM_COPY.siteError.lines] };

let cached: Copy | null = null;
function readCopy(): Copy {
  if (cached) return cached;
  const el = document.getElementById("site-error-copy");
  // Streaming: the boundary can render before the layout's copy script is parsed. Keep the
  // fallback for now (uncached) and read again once the document has loaded.
  if (!el?.textContent) return FALLBACK;
  try {
    cached = { ...FALLBACK, ...(JSON.parse(el.textContent) as Partial<Copy>) };
  } catch {
    cached = FALLBACK;
  }
  return cached;
}
function onLoaded(cb: () => void) {
  if (document.readyState !== "loading") return () => {};
  document.addEventListener("DOMContentLoaded", cb, { once: true });
  return () => document.removeEventListener("DOMContentLoaded", cb);
}

/** 500 boundary for public pages. Copy from Admin → Site → Error pages (rendered by the layout). */
export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const copy = useSyncExternalStore(onLoaded, readCopy, () => FALLBACK);
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="sec bgp" aria-labelledby="err-h">
      <div className="w art">
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
          <span className="kicker">{copy.kicker}</span>
          <h1 id="err-h" className="h1" style={{ maxWidth: "11ch" }}>
            {copy.lines.map((line, i) => (
              <span key={i} className="lnw">
                <span className="ln">{line}</span>
              </span>
            ))}
          </h1>
          {copy.lead ? <p className="lead">{copy.lead}</p> : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <button type="button" className="btn bp" onClick={reset}>
              {copy.retry}
            </button>
            <Link href="/" className="btn bs">
              {copy.home}
            </Link>
          </div>
          {copy.contact && copy.email ? (
            <p style={{ margin: 0, color: "var(--ink2)" }}>
              {copy.contact} <a href={`mailto:${copy.email}`}>{copy.email}</a>
            </p>
          ) : null}
        </div>
        {/* Server-made drawing markup (see ErrorCopy); decorative. */}
        {copy.art ? <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: copy.art }} /> : null}
      </div>
    </section>
  );
}
