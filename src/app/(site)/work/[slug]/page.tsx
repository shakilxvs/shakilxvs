import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { StackStrip } from "@/components/tech/stack-strip";
import { BrowserFrame } from "@/components/ui/browser-frame";
import { CldImage } from "@/components/ui/cld-image";
import { CtaPanel } from "@/components/ui/cta-panel";
import { ArrowIcon, BackIcon, ExternalIcon } from "@/components/ui/icons";
import { InlineText } from "@/components/ui/inline-text";
import { TestimonialSlot } from "@/components/ui/placeholders";
import { SectionHead } from "@/components/ui/section-head";
import { breadcrumbLd } from "@/lib/seo/jsonld";
import { withEntitySeo } from "@/lib/seo/entity-seo";
import { pageMetadata } from "@/lib/seo/metadata";
import { getShowPlaceholders } from "@/modules/settings";
import { getAdjacentProjects, getProject, isConcept, listProjectSlugs, PROJECT_STATE_LABELS } from "@/modules/projects";
import { studioTagOf } from "@/modules/projects/types";
import { practiceName } from "@/modules/services";
import { getStrings } from "@/modules/site/site-queries";
import { fmt } from "@/modules/site/strings";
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

  const [{ prev, next }, t] = await Promise.all([getAdjacentProjects(project.slug), getStrings()]);
  // Entries cached before the 0019 fields existed have none of them.
  const challenges = project.challenges ?? [];
  const solutions = project.solutions ?? [];
  const gallery = project.gallery ?? [];
  // The "concept" state is an admin marker too: no public page says "concept".
  const state = project.projectState && project.projectState !== "concept" && !isConcept(project) ? PROJECT_STATE_LABELS[project.projectState] : null;
  const path = `/work/${project.slug}`;
  const practice = practiceName(project.practice);
  const hasBody = project.body.length > 0;
  // A studio concept has no client, live site, results or testimonial to show.
  const concept = isConcept(project);
  // The Concept tag stays an admin marker: the page frames a concept as studio work in its copy.
  const publicTags = project.tags.filter((t) => !isConcept({ tags: [t] }));
  // A project without a client says so in a quiet tag ("Studio build" unless the owner reworded or hid it).
  const studio = studioTagOf(project);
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
            {t["case.back"]}
          </Link>
          <div className="tags" style={{ marginBottom: 24 }}>
            <span className="tag">{practice}</span>
            {project.industry ? <span className="tag">{project.industry}</span> : null}
            {state ? <span className="tag">{state}</span> : null}
            {studio ? <span className="tag tq">{studio}</span> : null}
          </div>
          <h1 id="cs-h" className="h1" style={{ fontSize: "clamp(38px, 7.4vw, 108px)", maxWidth: "13ch" }}>
            <span className="lnw">
              <span className="ln">{project.title}</span>
            </span>
          </h1>
          <p className="lead" style={{ marginTop: 32, fontSize: "clamp(18px, 1.5vw, 21px)" }}>
            {project.summary}
          </p>
          {project.liveUrl || project.repoUrl ? (
            <div className={s.links}>
              {project.liveUrl ? (
                <a href={project.liveUrl} className="btn bs" target="_blank" rel="noopener noreferrer">
                  {t["case.visit"]}
                  <ExternalIcon />
                  <span className="sr-only">{t["case.new_tab"]}</span>
                </a>
              ) : null}
              {project.repoUrl ? (
                <a href={project.repoUrl} className="btn bs" target="_blank" rel="noopener noreferrer">
                  {t["case.code"]}
                  <ExternalIcon />
                  <span className="sr-only">{t["case.new_tab"]}</span>
                </a>
              ) : null}
            </div>
          ) : null}
          <dl className={s.meta}>
            {project.client ? (
              <div>
                <dt>{t["case.client"]}</dt>
                <dd>{project.client}</dd>
              </div>
            ) : null}
            {project.industry ? (
              <div>
                <dt>{t["case.industry"]}</dt>
                <dd>{project.industry}</dd>
              </div>
            ) : null}
            <div>
              <dt>{t["case.practice"]}</dt>
              <dd>
                <Link href={`/services/${project.practice}`}>{practice}</Link>
              </dd>
            </div>
            {project.role ? (
              <div>
                <dt>{t["case.role"]}</dt>
                <dd>{project.role}</dd>
              </div>
            ) : null}
            {project.stack.length ? (
              <div className={s.metaStack}>
                <dt>{t["case.stack"]}</dt>
                <dd>
                  <StackStrip items={project.stack} size="sm" />
                </dd>
              </div>
            ) : null}
          </dl>
          <div className={`tile ${s.plate}`}>
            <BrowserFrame url={hostOf(project.liveUrl, project.client || project.title)} className="top rise">
              {tall ? (
                // Keyboard users can focus the region and scroll it with the arrow keys.
                <div className={s.scroll} tabIndex={0} role="region" aria-label={fmt(t["case.scrollable"], { alt: project.image.alt })}>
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
              {t["case.overview"]}
            </h2>
            {publicTags.length ? (
              <ul className="tags" aria-label={t["case.tags_aria"]} style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {publicTags.map((t) => (
                  <li key={t} className="tag">
                    {t}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {hasBody ? (
            <div className={s.body}>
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

      {challenges.length || solutions.length ? (
        <section className="sec" aria-label={`${t["case.challenge"]}, ${t["case.solution"]}`} style={{ background: "var(--bg2)" }}>
          <div className={`w ${s.cs}`}>
            {[
              { title: t["case.challenge"], paras: challenges },
              { title: t["case.solution"], paras: solutions },
            ]
              .filter((b) => b.paras.length)
              .map((b) => (
                <div key={b.title} className={`${s.csCol} rv`}>
                  <h2 className="h3">{b.title}</h2>
                  <div className={s.body}>
                    {b.paras.map((para, i) => (
                      <p key={i}>
                        <InlineText text={para} />
                      </p>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </section>
      ) : null}

      {gallery.length ? (
        <section className="bgp sec" aria-labelledby="gl-h">
          <div className="w">
            <SectionHead id="gl-h" title={t["case.gallery"]} />
            <ul className={s.gallery}>
              {gallery.map((img) => (
                <li key={img.path} className={`${s.plate} rv`}>
                  <CldImage path={img.path} alt={img.alt} width={img.width} height={img.height} sizes="(max-width: 760px) 92vw, 640px" className={s.shot} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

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
        <nav className="bgp" aria-label={t["case.more_aria"]} style={{ paddingBottom: "clamp(88px, 10vw, 150px)" }}>
          <div className={`w ${s.pager}`}>
            {prev ? (
              <Link href={`/work/${prev.slug}`} className={`${s.pagerLink} lift`}>
                <span className={`arr ${s.flip}`} aria-hidden="true">
                  <ArrowIcon />
                </span>
                <span style={{ flex: 1, textAlign: "right" }}>
                  <span style={{ display: "block", color: "var(--ink3)", fontWeight: 600, marginBottom: 6 }}>{t["case.previous"]}</span>
                  <span className="h3" style={{ display: "block", fontSize: 24 }}>
                    {prev.title}
                  </span>
                </span>
              </Link>
            ) : null}
            {next && next.slug !== project.slug ? (
              <Link href={`/work/${next.slug}`} className={`${s.pagerLink} ${s.pagerNext} lift`}>
                <span style={{ flex: 1 }}>
                  <span style={{ display: "block", color: "var(--ink3)", fontWeight: 600, marginBottom: 6 }}>{t["case.next"]}</span>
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
