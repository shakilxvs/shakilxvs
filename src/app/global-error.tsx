"use client";

import { SYSTEM_COPY } from "@/lib/copy/system";
// The root layout's font CSS rides along with globals.css, so both stay in one CSS file (see _fonts).
import "./_fonts";
import "./globals.css";

const C = SYSTEM_COPY.error;
const G = SYSTEM_COPY.globalError;

/* eslint-disable @next/next/no-html-link-for-pages -- a plain link on purpose: the root layout failed, so
   "Back home" is a full load, and next/link put a copy of the router link in a chunk every page loads. */

/** Last-resort 500 when the root layout itself fails. Renders its own document. */
// Built-in words only: this replaces the whole document, so no site data (or edited copy) is loaded.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <title>{G.documentTitle}</title>
        <main id="main" className="bgp">
          <section className="sec" aria-labelledby="gerr-h">
            <div className="w" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
              <span className="kicker">{C.kicker}</span>
              <h1 id="gerr-h" className="h1" style={{ maxWidth: "12ch" }}>
                {C.title}
              </h1>
              <p className="lead">
                {G.lead}
                {error.digest ? G.reference(error.digest) : ""}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                <button type="button" className="btn bp" onClick={() => retry()}>
                  {C.retry}
                </button>
                <a href="/" className="btn bs">
                  {C.home}
                </a>
              </div>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
