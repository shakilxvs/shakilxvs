import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

const LINKS = [
  ["Services", "/services"],
  ["Work", "/work"],
  ["Insights", "/insights"],
  ["Contact", "/contact"],
] as const;

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="bgp">
        <section className="sec" aria-labelledby="nf-h">
          <div className="w" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
            <span className="kicker">404</span>
            <h1 id="nf-h" className="h1" style={{ maxWidth: "11ch" }}>
              <span className="lnw">
                <span className="ln">This page</span>
              </span>
              <span className="lnw">
                <span className="ln">is not here.</span>
              </span>
            </h1>
            <p className="lead">It may have moved, or the link has a typo. These are a good place to start.</p>
            <nav aria-label="Suggested pages" style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href="/" className="btn bp">
                Back home
              </Link>
              {LINKS.map(([label, href]) => (
                <Link key={href} href={href} className="btn bs">
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
