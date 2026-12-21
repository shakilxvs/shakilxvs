import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/seo/json-ld";
import { CtaPanel } from "@/components/ui/cta-panel";
import { ArrowCircle } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { SectionHead } from "@/components/ui/section-head";
import { breadcrumbLd, serviceLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { getServiceExtras, listPractices } from "@/modules/services";
import { MiniMock } from "./_mocks";
import s from "./services.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Services",
  description: "Six practices under one roof: product engineering, commerce, websites, AI and automation, growth marketing and creative. Use one, or combine a few.",
  path: "/services",
});

const icon = (d: ReactNode) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    {d}
  </svg>
);

export default async function ServicesPage() {
  const [practices, extras] = await Promise.all([listPractices(), getServiceExtras()]);

  const models = [
    {
      title: "Project",
      text: "A fixed scope and a fixed quote.",
      icon: icon(
        <>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M8 12l3 3 5-6" />
        </>,
      ),
    },
    {
      title: "Retainer",
      text: "A monthly team for ongoing work.",
      icon: icon(
        <>
          <path d="M20 12a8 8 0 1 1-2.3-5.7" />
          <path d="M20 4v5h-5" />
        </>,
      ),
    },
    { title: extras.advisory.title, text: extras.advisory.text, icon: icon(<path d="M4 6h16v10H9l-5 4z" />) },
  ];

  return (
    <>
      <JsonLd
        data={[
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Services", path: "/services" },
          ]),
          ...practices.map((p) => serviceLd({ name: p.name, path: `/services/${p.slug}`, description: p.lead, serviceType: p.serviceTypes })),
        ]}
      />

      <section className="bgp hero" aria-labelledby="sv-h">
        <div className="w">
          <h1 id="sv-h" className="h1" style={{ maxWidth: "11ch" }}>
            <span className="lnw">
              <span className="ln">Build it.</span>
            </span>
            <span className="lnw">
              <span className="ln">Launch it.</span>
            </span>
            <span className="lnw">
              <span className="ln">Grow it.</span>
            </span>
          </h1>
          <div className="hrow">
            <p className="lead" style={{ fontSize: "clamp(18px, 1.5vw, 21px)" }}>
              Six practices under one roof. Use one, or combine a few.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href="/contact" className="btn bp">
                Start a project
              </Link>
              <Link href="/work" className="btn bs">
                See our work
              </Link>
            </div>
          </div>

          <ul className={`pg ${s.grid}`} aria-label="Practices">
            {practices.map((p) => (
              <li key={p.slug}>
                <Link href={`/services/${p.slug}`} className={`pc pastel lift ${s.card}`} style={pastel(p.pastel)}>
                  <MiniMock slug={p.slug} />
                  <span className={s.cardBody}>
                    <span>
                      <span className="pcn">{p.name}</span>
                      <span className="pcd">{p.short}</span>
                    </span>
                    <ArrowCircle />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="sec" aria-labelledby="em-h" style={{ background: "var(--bg2)" }}>
        <div className="w">
          <SectionHead id="em-h" title="Three ways to work with us" lead="Pick the shape that fits the work." />
          <ul className={s.models}>
            {models.map((m) => (
              <li key={m.title} className={`${s.model} rv`}>
                <span className={s.modelIcon}>{m.icon}</span>
                <h3 className="h3">{m.title}</h3>
                <p style={{ margin: 0, color: "var(--ink2)" }}>{m.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bgp sec" aria-labelledby="hw-h">
        <div className="w">
          <SectionHead id="hw-h" title="How we work" lead="The same four steps, whatever the size." />
          <ol className="sq">
            {extras.process.map((step, i) => (
              <li key={step.title} className="rv">
                <div className="sn" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <h3 className="h3" style={{ margin: "16px 0 8px", fontSize: 26 }}>
                  {step.title}
                </h3>
                <p style={{ margin: 0, color: "var(--ink2)" }}>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <CtaPanel title="Not sure where to start?" lead="Tell us the problem. We'll suggest the right practice." />
    </>
  );
}
