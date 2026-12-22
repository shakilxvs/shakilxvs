import Link from "next/link";
import { HandoffDrawing } from "@/components/tech/glyphs";
import { getSiteSettings } from "@/modules/settings/queries";
import { getStrings } from "@/modules/site/site-queries";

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

/**
 * Closing ink panel: one question, two actions, and the hand-off drawing on wide screens.
 * Anything not passed comes from Admin → Texts (Closing panel) and Settings → Contact email.
 */
export async function CtaPanel({ title, lead, id = "cta-h", primary, showEmail = true, email }: Props) {
  const [t, settings] = await Promise.all([getStrings(), getSiteSettings()]);
  const button = primary === undefined ? { label: t["cta.primary"], href: "/contact" } : primary;
  const mail = email ?? settings.contactEmail;
  return (
    <section className="bgp sec" aria-labelledby={id}>
      <div className="w">
        <div className="cta ctag dk rv">
          <div className="ctac">
            <h2 id={id} className="h1 ctah">
              {title ?? t["cta.title"]}
            </h2>
            <p className="lead">{lead ?? t["cta.lead"]}</p>
            <div className="ctab">
              {button ? (
                <Link href={button.href} className="btn bl">
                  {button.label}
                </Link>
              ) : null}
              {showEmail && mail ? (
                <a href={`mailto:${mail}`} className="btn bo">
                  {mail}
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
