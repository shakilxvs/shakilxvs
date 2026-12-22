import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { BrowserFrame } from "@/components/ui/browser-frame";
import { CldImage } from "@/components/ui/cld-image";
import { ConceptTag } from "@/components/ui/concept-tag";
import { CtaPanel } from "@/components/ui/cta-panel";
import { ArrowIcon, BackIcon, ExternalIcon } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { InlineText } from "@/components/ui/inline-text";
import { DraftTag, TestimonialSlot } from "@/components/ui/placeholders";
import { SectionHead } from "@/components/ui/section-head";
import { breadcrumbLd } from "@/lib/seo/jsonld";
import { withEntitySeo } from "@/lib/seo/entity-seo";
import { pageMetadata } from "@/lib/seo/metadata";
import { getShowPlaceholders } from "@/modules/settings";
import { getAdjacentProjects, getProject, isConcept, listProjectSlugs } from "@/modules/projects";
import { practiceName, practicePastel } from "@/modules/services";
import s from "../work.module.css";

type Props = { params: Promise<{ slug: string }> };

// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listProjectSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await getProject((await params).slug);
  if (!project) return {};
  return pageMetadata(withEntitySeo(project.seo, { title: project.title, description: project.summary, path: `/work/${project.slug}`, type: "article" as const, fileImage: true }));
}

function hostOf(url: string | null, fallback: string) {
  if (!url) return fallback;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return fallback;
  }
}

/** Outcome slots, filled only with figures the client has verified. */
const RESULT_SLOTS = ["[Outcome metric 1]", "[Outcome metric 2]", "[Outcome metric 3]"];

export default async function CaseStudyPage({ params }: Props) {
  const showPlaceholders = await getShowPlaceholders();
  const { slug } = await params;
  const project = await getProject(slug);
  if (!project) notFound();

  const { prev, next } = await getAdjacentProjects(project.slug);
  const path = `/work/${project.slug}`;
  const practice = practiceName(project.practice);
  const hasBody = project.body.length > 0;
  // A studio concept has no client, live site, results or testimonial to show.
  const concept = isConcept(project);
  // Screenshots taller than 4:3 scroll inside the frame instead of stretching the page.
  const tall = project.image.height / project.image.width > 0.75;
  const shot = (
    <CldImage
      path={project.image.path}
      alt={project.image.alt}
      width={project.image.width}
      height={project.image.height}
      sizes="(max-width: 1100px) 92vw, 1080px"
      priority
      className={s.shot}
    />
  );

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Work", path: "/work" },
          { name: project.title, path },
        ])}
      />

      <section className="bgp hero" aria-labelledby="cs-h">
        <div className="w">
          <Link href="/work" className={s.back}>
            <BackIcon />
            All work
          </Link>
          <div className="tags" style={{ marginBottom: 24 }}>
            {concept ? <ConceptTag /> : null}
            <span className="tag">{practice}</span>
            <span className="tag">{project.industry}</span>
            {project.draft ? <DraftTag>Draft, awaiting owner copy</DraftTag> : null}
          </div>
          <h1 id="cs-h" className="h1" style={{ fontSize: "clamp(38px, 7.4vw, 108px)", maxWidth: "13ch" }}>
            <span className="lnw">
              <span className="ln">{project.title}</span>
            </span>
          </h1>
          <p className="lead" style={{ marginTop: 32, fontSize: "clamp(18px, 1.5vw, 21px)" }}>
            {project.summary}
          </p>
          {project.liveUrl ? (
            <a href={project.liveUrl} className="btn bs" style={{ marginTop: 28 }} target="_blank" rel="noopener noreferrer">
              Visit the live site
              <ExternalIcon />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : null}
          <dl className={s.meta}>
            <div>
              <dt>Client</dt>
              <dd>{project.client || (concept ? "Studio concept" : "")}</dd>
            </div>
            <div>
              <dt>Industry</dt>
              <dd>{project.industry}</dd>
            </div>
            <div>
              <dt>Practice</dt>
              <dd>
                <Link href={`/services/${project.practice}`}>{practice}</Link>
              </dd>
            </div>
            <div>
              <dt>Stack</dt>
              <dd>{project.stack.join(", ")}</dd>
            </div>
          </dl>
          <div className="tile pastel" style={{ ...pastel(practicePastel(project.practice)), marginTop: "clamp(48px, 6vw, 72px)" }}>
            <BrowserFrame url={hostOf(project.liveUrl, project.client || "studio concept")} sample={false} className="top rise">
              {tall ? (
                // Keyboard users can focus the region and scroll it with the arrow keys.
                <div className={s.scroll} tabIndex={0} role="region" aria-label={`${project.image.alt}, scrollable`}>
                  {shot}
                </div>
              ) : (
                shot
              )}
            </BrowserFrame>
          </div>
        </div>
      </section>

      <section className="bgp sec" aria-labelledby="ov-h" style={{ paddingTop: 0 }}>
        <div className={`w ${s.two}`}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 20 }}>
            <h2 id="ov-h" className="h2">
              Overview
            </h2>
            {project.tags.length ? (
              <ul className="tags" aria-label="Tags" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {project.tags.map((t) => (
                  <li key={t} className="tag">
                    {t}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {hasBody ? (
            <div className={s.body}>
              {project.draft ? <DraftTag /> : null}
              {project.body.map((para, i) => (
                <p key={i}>
                  <InlineText text={para} />
                </p>
              ))}
            </div>
          ) : (
            <div className={s.body}>
              <p>{project.summary}</p>
              {showPlaceholders ? (
                <div className="ph" style={{ alignItems: "flex-start", textAlign: "left", minHeight: 160 }}>
                  <span className="tag">Draft, case study not written yet</span>
                  <span>[Case study: the brief, what we built and how it went. Written by Shakil and approved by the client.]</span>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>

      {showPlaceholders && !concept ? (
        <section className="sec" aria-labelledby="rs-h" style={{ background: "var(--bg2)" }}>
          <div className="w">
            <SectionHead id="rs-h" title="Results" lead="Real figures go here once the client verifies them." />
            <ul className={s.stats}>
              {RESULT_SLOTS.map((label) => (
                <li key={label}>
                  <div className={s.statValue}>[Verified figure]</div>
                  <p style={{ margin: "12px 0 0", fontWeight: 600, fontSize: 18 }}>{label}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {concept ? null : <TestimonialSlot />}

      {prev || next ? (
        <nav className="bgp" aria-label="More case studies" style={{ paddingBottom: "clamp(88px, 10vw, 150px)" }}>
          <div className={`w ${s.pager}`}>
            {prev ? (
              <Link href={`/work/${prev.slug}`} className={`${s.pagerLink} lift`}>
                <span className={`arr ${s.flip}`} aria-hidden="true">
                  <ArrowIcon />
                </span>
                <span style={{ flex: 1, textAlign: "right" }}>
                  <span style={{ display: "block", color: "var(--ink3)", fontWeight: 600, marginBottom: 6 }}>Previous</span>
                  <span className="h3" style={{ display: "block", fontSize: 24 }}>
                    {prev.title}
                  </span>
                </span>
              </Link>
            ) : null}
            {next && next.slug !== project.slug ? (
              <Link href={`/work/${next.slug}`} className={`${s.pagerLink} ${s.pagerNext} lift`}>
                <span style={{ flex: 1 }}>
                  <span style={{ display: "block", color: "var(--ink3)", fontWeight: 600, marginBottom: 6 }}>Next</span>
                  <span className="h3" style={{ display: "block", fontSize: 24 }}>
                    {next.title}
                  </span>
                </span>
                <span className="arr" aria-hidden="true">
                  <ArrowIcon />
                </span>
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}

      <CtaPanel />
    </>
  );
}
