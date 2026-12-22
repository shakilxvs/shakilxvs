import Link from "next/link";
import { HandoffDrawing } from "@/components/tech/glyphs";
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

/** Closing ink panel: one question, two actions, and the hand-off drawing on wide screens. */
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
        <div className="cta ctag dk rv">
          <div className="ctac">
            <h2 id={id} className="h1 ctah">
              {title}
            </h2>
            <p className="lead">{lead}</p>
            <div className="ctab">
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
          <HandoffDrawing className="ctad" />
        </div>
      </div>
    </section>
  );
}
