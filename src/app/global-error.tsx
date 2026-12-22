"use client";

import Link from "next/link";
import "./globals.css";

/** Last-resort 500 when the root layout itself fails. Renders its own document. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <title>Something went wrong · shakilxvs</title>
        <main id="main" className="bgp">
          <section className="sec" aria-labelledby="gerr-h">
            <div className="w" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
              <span className="kicker">500</span>
              <h1 id="gerr-h" className="h1" style={{ maxWidth: "12ch" }}>
                Something went wrong on our side.
              </h1>
              <p className="lead">
                Please try again in a moment.
                {error.digest ? ` Reference: ${error.digest}.` : ""}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                <button type="button" className="btn bp" onClick={() => retry()}>
                  Try again
                </button>
                <Link href="/" className="btn bs">
                  Back home
                </Link>
              </div>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
