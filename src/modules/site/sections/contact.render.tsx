import Link from "next/link";
import { briefLabels } from "@/app/(site)/contact/brief-labels";
import { ContactPanel } from "@/app/(site)/contact/contact-panel";
import { HeroArt } from "@/components/tech/hero-art";
import s from "@/app/(site)/contact/contact.module.css";
import { ArrowIcon } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { SITE } from "@/lib/site";
import { localizeRoutes } from "@/modules/inquiries/route-copy";
import { getClientPortalOpen } from "@/modules/people/client-portal";
import { getShowPlaceholders, getSiteSettings } from "@/modules/settings";
import { withoutClosedPortal } from "@/modules/site/globals";
import { getStrings } from "@/modules/site/site-queries";
import { stackKeys } from "@/modules/tech/fields";
import type { ContactMainProps } from "./contact.defs";
import type { SectionComponent } from "./types";

const Main: SectionComponent<ContactMainProps> = async ({ props: p, ctx }) => {
  const [settings, strings, portalOpen, slots] = await Promise.all([
    getSiteSettings(),
    getStrings(),
    getClientPortalOpen().catch(() => false),
    getShowPlaceholders(),
  ]);
  const routes = withoutClosedPortal(p.routes, portalOpen);
  return (
    <section className="bgp hero" aria-labelledby={ctx.id("ct-h")}>
      <div className="w">
        <div className={p.art !== "none" ? "htop has-art" : undefined}>
          <div className="hcopy">
            <h1 id={ctx.id("ct-h")} className="h1" style={{ maxWidth: "12ch", fontSize: "clamp(44px, 7vw, 104px)" }}>
              {p.lines.map((line, i) => (
                <span key={i} className="lnw">
                  <span className="ln">{line}</span>
                </span>
              ))}
            </h1>
            <p className="lead" style={{ margin: 0, fontSize: "clamp(18px, 1.5vw, 21px)" }}>
              {p.lead}
            </p>
          </div>
          {p.art !== "none" ? (
            <div className="hart">
              <HeroArt kind={p.art} stack={stackKeys(p.artStack)} />
            </div>
          ) : null}
        </div>

        <div className={s.grid}>
          <ContactPanel
            replyWindow={settings.replyWindow}
            showPlaceholders={slots}
            labels={briefLabels(strings)}
            routes={localizeRoutes(strings)}
          />

          <aside aria-label={p.asideLabel} style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div
              className="pastel"
              style={{ ...pastel(1), padding: 32, borderRadius: "var(--r3)", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 14 }}
            >
              <h2 className="h3">{p.emailTitle}</h2>
              <p style={{ margin: 0, color: "var(--ink2)" }}>{p.emailText}</p>
              <a href={`mailto:${SITE.email}`} className="btn bp" style={{ marginTop: 6 }}>
                {SITE.email}
              </a>
            </div>
            {routes.length ? (
              <nav aria-label={p.routesLabel} className={s.routes}>
                {routes.map((r) => (
                  <Link key={r.href} href={r.href}>
                    {r.label}
                    <ArrowIcon size={20} />
                  </Link>
                ))}
              </nav>
            ) : null}
            {p.location ? <p style={{ margin: 0, color: "var(--ink3)", fontSize: 15 }}>{p.location}</p> : null}
          </aside>
        </div>
      </div>
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = {
  "contact.main": Main,
};
