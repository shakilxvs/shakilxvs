"use client";

import Link from "next/link";
import { useEffect } from "react";

/** 500 for any route below the root layout. Keeps the page calm and offers a retry. */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="bgp">
      <section className="sec" aria-labelledby="err-h">
        <div className="w" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
          <span className="kicker">500</span>
          <h1 id="err-h" className="h1" style={{ maxWidth: "12ch" }}>
            Something went wrong on our side.
          </h1>
          <p className="lead">
            The page could not load. Try again in a moment.
            {error.digest ? ` If it keeps happening, quote reference ${error.digest} when you contact us.` : ""}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <button type="button" className="btn bp" onClick={() => retry()}>
              Try again
            </button>
            <Link href="/" className="btn bs">
              Back home
            </Link>
            <Link href="/contact" className="btn bs">
              Contact
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
