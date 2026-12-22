import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { WorkCard } from "@/components/cards/work-card";
import { JsonLd } from "@/components/seo/json-ld";
import { BrowserFrame } from "@/components/ui/browser-frame";
import { CtaPanel } from "@/components/ui/cta-panel";
import { BackIcon } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { SectionHead } from "@/components/ui/section-head";
import { breadcrumbLd, serviceLd } from "@/lib/seo/jsonld";
import { withEntitySeo } from "@/lib/seo/entity-seo";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { listProjects } from "@/modules/projects";
import { getPractice, getServiceExtras, listPracticeSlugs } from "@/modules/services";
import { HERO_MOCKS } from "../_mocks";
import s from "../services.module.css";

type Props = { params: Promise<{ slug: string }> };

// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listPracticeSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const practice = await getPractice((await params).slug);
  if (!practice) return {};
  return pageMetadata(withEntitySeo(practice.seo, { title: practice.name, description: practice.lead, path: `/services/${practice.slug}`, fileImage: true }));
}

/** "Product Engineering" -> ["Product", "Engineering"]; "AI & Automation" -> ["AI", "& Automation"]. */
function titleLines(name: string) {
  const amp = name.indexOf(" & ");
  if (amp > 0) return [name.slice(0, amp), name.slice(amp + 1)];
  const sp = name.indexOf(" ");
  return sp > 0 ? [name.slice(0, sp), name.slice(sp + 1)] : [name];
}

const svg = (d: ReactNode) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    {d}
  </svg>
);

/** One generic icon per "what we build" card, in order. */
const BUILD_ICONS = [
  svg(
    <>
      <rect x="3" y="4" width="18" height="14" rx="2.5" />
      <path d="M3 9h18M8 21h8" />
    </>,
  ),
  svg(<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />),
  svg(
    <>
      <path d="M3 9l9-5 9 5v11H3z" />
      <path d="M8 20v-6h8v6" />
    </>,
  ),
  svg(
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>,
  ),
];

export default async function PracticePage({ params }: Props) {
  const { slug } = await params;
  const practice = await getPractice(slug);
  if (!practice) notFound();

  const [extras, related] = await Promise.all([getServiceExtras(), listProjects({ practice: practice.slug })]);
  const hero = HERO_MOCKS[practice.slug];
  const path = `/services/${practice.slug}`;
  const lines = titleLines(practice.name);

  return (
    <>
      <JsonLd
        data={[
          serviceLd({ name: practice.name, path, description: practice.lead, serviceType: practice.serviceTypes }),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Services", path: "/services" },
            { name: practice.name, path },
          ]),
        ]}
      />

      <section className="bgp hero" aria-labelledby="sd-h">
        <div className="w">
          <Link href="/services" className={s.back}>
            <BackIcon />
            All services
          </Link>
          <h1 id="sd-h" className="h1" style={{ maxWidth: "11ch" }} aria-label={practice.name}>
            {lines.map((line) => (
              <span key={line} className="lnw" aria-hidden="true">
                <span className="ln">{line}</span>
              </span>
            ))}
          </h1>
          <div className="hrow">
            <p className="lead" style={{ fontSize: "clamp(18px, 1.5vw, 21px)" }}>
              {practice.lead}
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href="/contact" className="btn bp">
                Start a project
              </Link>
              {related.length ? (
                <Link href={`/work?practice=${practice.slug}`} className="btn bs">
                  See related work
                </Link>
              ) : (
                <Link href="/work" className="btn bs">
                  See our work
                </Link>
              )}
            </div>
          </div>
          {hero ? (
            <div className="tile pastel" style={pastel(practice.pastel)}>
              <BrowserFrame url={hero.url} className="top rise" role="img" labelledBy="sd-mock">
                <span id="sd-mock" hidden>
                  {hero.label}
                </span>
                {hero.panel}
              </BrowserFrame>
            </div>
          ) : null}
        </div>
      </section>

      <section className="bgp sec" aria-labelledby="wb-h">
        <div className="w">
          <SectionHead id="wb-h" title="What we build" lead={practice.headline} />
          <ul className={s.build}>
            {practice.includes.map((item, i) => (
              <li key={item.title} className={`${s.buildCard} pastel rv`} style={pastel(practice.pastel)}>
                <span className={s.buildIcon}>{BUILD_ICONS[i % BUILD_ICONS.length]}</span>
                <div>
                  <h3 className="h3" style={{ fontSize: 26, marginBottom: 8 }}>
                    {item.title}
                  </h3>
                  <span style={{ color: "var(--ink2)" }}>{item.text}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="sec" aria-labelledby="pr-h" style={{ background: "var(--bg2)" }}>
        <div className="w">
          <SectionHead id="pr-h" title="How we work" lead="Small steps, something real at each one." />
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

      <section className="bgp sec" aria-labelledby="yg-h">
        <div className={`w ${s.two}`}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 24 }}>
            <h2 id="yg-h" className="h2">
              What you get
            </h2>
            <p className="lead">Everything is yours from day one.</p>
            <div>
              <h3 style={{ margin: "0 0 12px", fontSize: 15, fontWeight: 600, color: "var(--ink2)" }}>Tools we use</h3>
              <ul className="tags" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {practice.tools.map((t) => (
                  <li key={t} className="tag">
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <ul className={s.checks}>
            {practice.deliverables.map((d) => (
              <li key={d}>
                <span className={s.check}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                </span>
                {d}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {related.length ? (
        <section className="sec" aria-labelledby="rw-h" style={{ background: "var(--bg2)" }}>
          <div className="w">
            <SectionHead
              id="rw-h"
              title="Related work"
              lead="Live sites and stores, built for real clients."
              action={{ href: `/work?practice=${practice.slug}`, label: "See all work" }}
            />
            <ul className="wg sw">
              {related.slice(0, 3).map((p) => (
                <li key={p.slug}>
                  <WorkCard project={p} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className="bgp sec" aria-labelledby="fq-h">
        <div className={`w ${s.two}`}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 24 }}>
            <h2 id="fq-h" className="h2">
              Questions
            </h2>
            <p className="lead">Not here? Ask us directly.</p>
            <a href={`mailto:${SITE.email}`} className="btn bs">
              {SITE.email}
            </a>
          </div>
          <ul className={s.faq}>
            {extras.faqs.map((f) => (
              <li key={f.q}>
                <details>
                  <summary>
                    <span>{f.q}</span>
                    <span className={s.faqIcon} aria-hidden="true">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                    </span>
                  </summary>
                  <p>{f.a}</p>
                </details>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <CtaPanel title="Have something in mind?" lead="Tell us what it needs to do. We reply with clear next steps." />
    </>
  );
}
