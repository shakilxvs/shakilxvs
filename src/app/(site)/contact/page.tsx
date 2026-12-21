import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { ArrowIcon } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { breadcrumbLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { getSiteSettings } from "@/modules/settings";
import { BriefForm } from "./brief-form";
import s from "./contact.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Start a project",
  description: "Tell us what you're building. Five short steps, then we reply with clear next steps.",
  path: "/contact",
});

const ROUTES = [
  { label: "Looking for a job", href: "/careers" },
  { label: "Pay an invoice", href: "/pay" },
  { label: "Client login", href: "/portal" },
];

export default async function ContactPage() {
  const settings = await getSiteSettings();
  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Contact", path: "/contact" },
        ])}
      />
      <section className="bgp hero" aria-labelledby="ct-h">
        <div className="w">
          <h1 id="ct-h" className="h1" style={{ maxWidth: "12ch", fontSize: "clamp(44px, 7vw, 104px)" }}>
            <span className="lnw">
              <span className="ln">Tell us what</span>
            </span>
            <span className="lnw">
              <span className="ln">you&apos;re building.</span>
            </span>
          </h1>
          <p className="lead" style={{ marginTop: 32, fontSize: "clamp(18px, 1.5vw, 21px)" }}>
            Five short steps. We reply with clear next steps.
          </p>

          <div className={s.grid}>
            <BriefForm replyWindow={settings.replyWindow} showPlaceholders={settings.showPlaceholders} />

            <aside aria-label="Other ways to reach us" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
              <div
                className="pastel"
                style={{ ...pastel(1), padding: 32, borderRadius: "var(--r3)", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 14 }}
              >
                <h2 className="h3">Prefer email?</h2>
                <p style={{ margin: 0, color: "var(--ink2)" }}>Write to us directly. Same reply, same people.</p>
                <a href={`mailto:${SITE.email}`} className="btn bp" style={{ marginTop: 6 }}>
                  {SITE.email}
                </a>
              </div>
              <nav aria-label="Other routes" className={s.routes} style={{ padding: "0 8px" }}>
                {ROUTES.map((r) => (
                  <Link key={r.href} href={r.href}>
                    {r.label}
                    <ArrowIcon size={20} />
                  </Link>
                ))}
              </nav>
              <p style={{ margin: 0, padding: "0 8px", color: "var(--ink3)", fontSize: 15 }}>
                {SITE.location.city}, {SITE.location.timezone}. Remote-first.
              </p>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
