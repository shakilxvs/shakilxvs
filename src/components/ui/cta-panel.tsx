import Link from "next/link";
import { SITE } from "@/lib/site";

type Props = { title?: string; lead?: string; id?: string };

/** Closing ink panel: one question, two actions. */
export function CtaPanel({
  title = "Have something to build?",
  lead = "Tell us about it. We reply with clear next steps.",
  id = "cta-h",
}: Props) {
  return (
    <section className="bgp sec" aria-labelledby={id}>
      <div className="w">
        <div className="cta dk rv">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 24 }}>
            <h2 id={id} className="h1" style={{ fontSize: "clamp(44px, 6.4vw, 96px)", maxWidth: "11ch" }}>
              {title}
            </h2>
            <p className="lead">{lead}</p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <Link href="/contact" className="btn bl">
              Start a project
            </Link>
            <a href={`mailto:${SITE.email}`} className="btn bo">
              {SITE.email}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
