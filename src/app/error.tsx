"use client";

import { useEffect } from "react";
import { SYSTEM_COPY } from "@/lib/copy/system";

const C = SYSTEM_COPY.error;

/* eslint-disable @next/next/no-html-link-for-pages -- plain links on purpose: a full load is the surer way
   out of an error, and next/link made this boundary a second copy of the router link in a chunk every page
   loads (global-error.tsx too). */

/** 500 for any route below the root layout. Keeps the page calm and offers a retry. */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="bgp">
      <section className="sec" aria-labelledby="err-h">
        <div className="w" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
          <span className="kicker">{C.kicker}</span>
          <h1 id="err-h" className="h1" style={{ maxWidth: "12ch" }}>
            {C.title}
          </h1>
          <p className="lead">
            {C.lead}
            {error.digest ? C.reference(error.digest) : ""}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <button type="button" className="btn bp" onClick={() => retry()}>
              {C.retry}
            </button>
            <a href="/" className="btn bs">
              {C.home}
            </a>
            <a href="/contact" className="btn bs">
              {C.contact}
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
