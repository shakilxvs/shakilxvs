import Link from "next/link";
import { SITE } from "@/lib/site";

type Props = {
  title?: string;
  lead?: string;
  id?: string;
  /** Main button; null hides it. */
  primary?: { label: string; href: string } | null;
  /** The studio email as a second button. */
  showEmail?: boolean;
  email?: string;
};

/** Closing ink panel: one question, two actions. */
export function CtaPanel({
  title = "Have something to build?",
  lead = "Tell us about it. We reply with clear next steps.",
  id = "cta-h",
  primary = { label: "Start a project", href: "/contact" },
  showEmail = true,
  email = SITE.email,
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
            {primary ? (
              <Link href={primary.href} className="btn bl">
                {primary.label}
              </Link>
            ) : null}
            {showEmail ? (
              <a href={`mailto:${email}`} className="btn bo">
                {email}
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
