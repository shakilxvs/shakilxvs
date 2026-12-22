import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { SYSTEM_COPY } from "@/lib/copy/system";

const C = SYSTEM_COPY.notFound;

export const metadata: Metadata = {
  title: C.metaTitle,
  robots: { index: false },
};

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="bgp">
        <section className="sec" aria-labelledby="nf-h">
          <div className="w" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
            <span className="kicker">{C.kicker}</span>
            <h1 id="nf-h" className="h1" style={{ maxWidth: "11ch" }}>
              <span className="lnw">
                <span className="ln">{C.titleLines[0]}</span>
              </span>
              <span className="lnw">
                <span className="ln">{C.titleLines[1]}</span>
              </span>
            </h1>
            <p className="lead">{C.lead}</p>
            <nav aria-label={C.linksLabel} style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href="/" className="btn bp">
                {C.home}
              </Link>
              {C.links.map(([label, href]) => (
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
