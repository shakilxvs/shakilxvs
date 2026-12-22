import Link from "next/link";
import { MissingPlateDrawing } from "@/components/tech/glyphs";
import { SYSTEM_COPY } from "@/lib/copy/system";
import { getSiteGlobals } from "@/modules/site/site-queries";

/** The 404 body (Admin → Site → Error pages). Wrapped by app/not-found.tsx and (site)/not-found.tsx. */
export async function NotFoundContent() {
  const { errorPages } = await getSiteGlobals();
  const nf = errorPages.notFound;
  return (
    <section className="sec" aria-labelledby="nf-h">
      <div className="w art">
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
        <span className="kicker">{nf.kicker}</span>
        <h1 id="nf-h" className="h1" style={{ maxWidth: "11ch" }}>
          {nf.lines.map((line, i) => (
            <span key={i} className="lnw">
              <span className="ln">{line}</span>
            </span>
          ))}
        </h1>
        {nf.lead ? <p className="lead">{nf.lead}</p> : null}
        <nav aria-label={nf.linksLabel || SYSTEM_COPY.notFound.linksLabel} style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <Link href="/" className="btn bp">
            {nf.home}
          </Link>
          {nf.links.map((l) => (
            <Link key={l.href} href={l.href} className="btn bs">
              {l.label}
            </Link>
          ))}
        </nav>
        </div>
        <MissingPlateDrawing className="artd" />
      </div>
    </section>
  );
}
