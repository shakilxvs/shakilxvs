"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";

type Copy = { kicker: string; lines: string[]; lead: string; retry: string; home: string };

const FALLBACK: Copy = {
  kicker: "Error",
  lines: ["Something", "went wrong."],
  lead: "We could not load this page. Try again in a moment, or head back home.",
  retry: "Try again",
  home: "Back home",
};

let cached: Copy | null = null;
function readCopy(): Copy {
  if (cached) return cached;
  try {
    const el = document.getElementById("site-error-copy");
    cached = el?.textContent ? { ...FALLBACK, ...(JSON.parse(el.textContent) as Partial<Copy>) } : FALLBACK;
  } catch {
    cached = FALLBACK;
  }
  return cached;
}
const noop = () => () => {};

/** 500 boundary for public pages. Copy from Admin → Site → Error pages (rendered by the layout). */
export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const copy = useSyncExternalStore(noop, readCopy, () => FALLBACK);
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="sec bgp" aria-labelledby="err-h">
      <div className="w" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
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
      </div>
    </section>
  );
}
