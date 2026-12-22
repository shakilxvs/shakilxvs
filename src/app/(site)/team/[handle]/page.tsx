import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WorkCard } from "@/components/cards/work-card";
import { JsonLd } from "@/components/seo/json-ld";
import { CldImage } from "@/components/ui/cld-image";
import { CtaPanel } from "@/components/ui/cta-panel";
import { ArrowCircle, BackIcon } from "@/components/ui/icons";
import { PhotoSlot } from "@/components/ui/placeholders";
import { cldStatic } from "@/lib/cloudinary-loader";
import { formatDate } from "@/lib/format";
import { breadcrumbLd, personLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { listLatestPosts } from "@/modules/blog";
import { disciplineName, getPerson, listPersonHandles } from "@/modules/people";
import { getPortfolioForHandle } from "@/modules/portfolio/queries";
import { portfolioUrl } from "@/modules/portfolio/urls";
import { experienceDates } from "@/modules/people/profile-extras";
import { detectPlatform, PlatformIcon } from "@/modules/portfolio/icons";
import { listFeaturedProjects, listProjects, type Project } from "@/modules/projects";
import type { ProfileProject } from "@/lib/db/schema";
import { StackStrip } from "@/components/tech/stack-strip";
import { getSiteSettings, getSocialProfiles } from "@/modules/settings";
import { getStrings } from "@/modules/site/site-queries";
import { fmt, type Strings } from "@/modules/site/strings";
import s from "./profile.module.css";

type Props = { params: Promise<{ handle: string }> };

/** "Remote", "Anywhere"… are not places: "based in Remote" reads wrong, so those get their own wording. */
const NOT_A_PLACE = /^(remote|anywhere|worldwide|distributed|global)\b/i;

function placeOf(location: string): { kind: "city"; city: string } | { kind: "remote" | "none" } {
  const city = location.split(",")[0].trim();
  if (!city) return { kind: "none" };
  return NOT_A_PLACE.test(city) ? { kind: "remote" } : { kind: "city", city };
}

function aboutLead(t: Strings, role: string, location: string) {
  const place = placeOf(location);
  if (place.kind === "city") return fmt(t["team.about_lead"], { role, city: place.city });
  return fmt(t[place.kind === "remote" ? "team.about_lead_remote" : "team.about_lead_plain"], { role });
}

function metaDescription(t: Strings, name: string, role: string, location: string) {
  const kind = placeOf(location).kind;
  const key = kind === "city" ? "team.meta_description" : kind === "remote" ? "team.meta_description_remote" : "team.meta_description_plain";
  return fmt(t[key], { name, role: role.toLowerCase(), location: location.trim() });
}

// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listPersonHandles()).map((handle) => ({ handle }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const [p, t] = await Promise.all([getPerson(handle), getStrings()]);
  if (!p) return {};
  return pageMetadata({
    title: p.name,
    description: metaDescription(t, p.name, p.role, p.location),
    path: `/team/${p.handle}`,
    type: "profile",
    fileImage: true,
    noindex: p.sample,
  });
}

export default async function ProfilePage({ params }: Props) {
  const { handle } = await params;
  const p = await getPerson(handle);
  if (!p) notFound();

  const path = `/team/${p.handle}`;
  const [first, ...rest] = p.name.split(" ");
  const last = rest.join(" ");
  const skills = p.skills ?? [];
  const technologies = p.technologies ?? [];
  const experience = p.experience ?? [];
  const picked = p.projects ?? [];
  // Projects the person picked (studio case studies by slug, plus free entries). The founder
  // without picks keeps the studio's featured work; Insights are the founder's writing.
  const [published, featured, posts] = await Promise.all([
    picked.some((x) => x.kind === "work") ? listProjects() : Promise.resolve([]),
    p.isFounder && !picked.length ? listFeaturedProjects(3) : Promise.resolve([]),
    p.isFounder ? listLatestPosts(3) : Promise.resolve([]),
  ]);
  type Shown = Extract<ProfileProject, { kind: "free" }> | { kind: "work"; project: Project };
  const projects: Shown[] = picked.length
    ? picked.flatMap((x): Shown[] => {
        if (x.kind === "free") return [x];
        const project = published.find((w) => w.slug === x.slug);
        return project ? [{ kind: "work" as const, project }] : [];
      })
    : featured.map((project) => ({ kind: "work" as const, project }));
  const [folio, t, settings, studioProfiles] = await Promise.all([
    getPortfolioForHandle(p.handle),
    getStrings(),
    getSiteSettings(),
    p.isFounder ? getSocialProfiles() : Promise.resolve([]),
  ]);
  const email = settings.contactEmail;
  const sameAs = p.isFounder ? studioProfiles.map((x) => x.href) : p.socials.map((x) => x.href);
  // The bands under the hero alternate tint / page colour by what actually renders, so two bands
  // of one colour never meet with a doubled gap. A member with no posts gets no Writing band.
  const bands = ["about", ...(experience.length ? ["experience"] : []), ...(projects.length ? ["work"] : []), ...(posts.length ? ["writing"] : [])];
  const band = (key: string) => (bands.indexOf(key) % 2 === 0 ? { className: "sec", style: { background: "var(--bg2)" } } : { className: "bgp sec" });

  return (
    <>
      <JsonLd
        data={[
          ...(p.sample ? [] : [personLd({
            name: p.name,
            path,
            jobTitle: p.role,
            image: p.photo ? cldStatic(p.photo.path, "c_fill,g_face,w_800,h_800,f_jpg,q_auto") : undefined,
            description: p.bioIsDraft ? undefined : p.bio,
            sameAs,
          })]),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Team", path: "/team" },
            { name: p.name, path },
          ]),
        ]}
      />

      <section className={`bgp ${s.hero}`} aria-labelledby="hero-h">
        <div className={`w ${s.pf}`}>
          <div className={s.col}>
            <Link href="/team" className={s.back}>
              <BackIcon />
              {t["team.back"]}
            </Link>
            <span style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <span className="tag">{p.alumni ? t["team.tag_alumni"] : p.isFounder ? t["team.tag_founder"] : disciplineName(p.discipline)}</span>
            </span>
            <h1 id="hero-h" className="h1" aria-label={p.name}>
              <span className="lnw" aria-hidden="true">
                <span className="ln">{first}</span>
              </span>
              {last ? (
                <span className="lnw" aria-hidden="true">
                  <span className="ln">{last}.</span>
                </span>
              ) : null}
            </h1>
            <p className="lead" style={{ fontSize: "clamp(19px, 1.6vw, 23px)", margin: 0 }}>
              {p.alumni ? fmt(t["team.alumni_role"], { role: p.role.toLowerCase() }) : p.role}
            </p>
            <div className={s.who}>
              <span>@{p.handle}</span>
              <span style={{ color: "var(--ink2)" }}>{p.location}</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 8 }}>
              <Link href="/contact" className="btn bp">
                {p.alumni ? t["team.cta_alumni"] : fmt(t["team.cta"], { first })}
              </Link>
              {email ? (
                <a href={`mailto:${email}`} className="btn bs">
                  {email}
                </a>
              ) : null}
              {folio ? (
                <a href={portfolioUrl(folio)} className="btn bs" data-portfolio-link>
                  {portfolioUrl(folio).replace(/^https?:\/\//, "")}
                </a>
              ) : null}
            </div>
            {p.socials.length ? (
              <ul className={s.links} aria-label={t["team.profiles_aria"]}>
                {p.socials.map((x) => (
                  <li key={x.href}>
                    <a href={x.href} className={s.sl} rel="me noopener noreferrer" target="_blank">
                      <PlatformIcon k={detectPlatform(x.href).key} size={18} />
                      {x.label}
                      <span className="sr-only"> {t["case.new_tab"]}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {p.photo ? (
            <CldImage
              path={p.photo.path}
              crop="c_fill,g_face,ar_4:5"
              alt={p.photo.alt}
              width={840}
              height={1050}
              sizes="(max-width: 560px) calc(100vw - 40px), (max-width: 1000px) 36vw, 420px"
              priority
              className={`${s.photo} rise`}
            />
          ) : (
            <PhotoSlot label={fmt(t["team.photo_missing"], { first })} className="rise" />
          )}
        </div>
      </section>

      <section {...band("about")} aria-labelledby="ab-h">
        <div className="w">
          <div className="shd">
            <h2 id="ab-h" className="h2">
              {t["team.about_title"]}
            </h2>
            <p className="lead">{aboutLead(t, p.role, p.location)}</p>
          </div>
          <div className={s.ab}>
            <div className={s.bx}>
              <p>{p.bio}</p>
            </div>
            {p.focus.length || skills.length || technologies.length ? (
              <div className={s.bx}>
                {p.focus.length ? (
                  <>
                    <h3 className="h3" style={{ fontSize: 22 }}>
                      {t["team.focus_title"]}
                    </h3>
                    <ul className={s.tg}>
                      {p.focus.map((f) => (
                        <li key={f} className="tag">
                          {f}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                {skills.length ? (
                  <>
                    <h3 className="h3" style={{ fontSize: 22 }}>
                      {t["team.skills_title"]}
                    </h3>
                    <ul className={s.tg} aria-label={t["team.skills_title"]}>
                      {skills.map((f) => (
                        <li key={f} className="tag">
                          {f}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                {technologies.length ? (
                  <>
                    <h3 className="h3" style={{ fontSize: 22 }}>
                      {t["team.tech_title"]}
                    </h3>
                    <StackStrip items={technologies} label={t["team.tech_title"]} />
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {experience.length ? (
        <section {...band("experience")} aria-labelledby="ex-h">
          <div className="w">
            <div className="shd">
              <h2 id="ex-h" className="h2">
                {t["team.experience_title"]}
              </h2>
              <p className="lead">{fmt(t["team.experience_lead"], { first })}</p>
            </div>
            <ol className={s.tl}>
              {experience.map((e, i) => (
                <li key={`${e.role}-${e.start}-${i}`} className={s.tlItem}>
                  <span className={s.tlDates}>{experienceDates(e, t["team.present"])}</span>
                  <div className={s.tlBody}>
                    <h3 className="h3" style={{ fontSize: 22 }}>
                      {e.role}
                      {e.org ? <span className={s.tlOrg}> · {e.org}</span> : null}
                    </h3>
                    {e.summary ? <p>{e.summary}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      {projects.length ? (
        <section {...band("work")} aria-labelledby="wk-h">
          <div className="w">
            <div className="shd">
              <h2 id="wk-h" className="h2">
                {t["team.work_title"]}
              </h2>
              <p className="lead">{fmt(t["team.work_lead"], { first })}</p>
            </div>
            <ul className="wg sw" role="list">
              {projects.map((x, i) =>
                x.kind === "work" ? (
                  <li key={x.project.slug}>
                    <WorkCard project={x.project} />
                  </li>
                ) : (
                  <li key={`free-${i}`}>
                    <div className={s.pj}>
                      {x.year ? <span className="tag">{x.year}</span> : null}
                      <h3 className="h3" style={{ fontSize: 24 }}>
                        {x.url ? (
                          <a href={x.url} rel="noopener noreferrer" target="_blank">
                            {x.title}
                            <span className="sr-only"> {t["case.new_tab"]}</span>
                          </a>
                        ) : (
                          x.title
                        )}
                      </h3>
                      {x.summary ? <p>{x.summary}</p> : null}
                    </div>
                  </li>
                ),
              )}
            </ul>
          </div>
        </section>
      ) : null}

      {posts.length ? (
        <section {...band("writing")} aria-labelledby="wr-h">
          <div className="w">
            <div className="shd">
              <h2 id="wr-h" className="h2">
                {t["team.writing_title"]}
              </h2>
              <p className="lead">{t["team.writing_lead"]}</p>
            </div>
            <ul role="list" className={s.wl}>
              {posts.map((post) => (
                <li key={post.slug}>
                  <Link href={`/insights/${post.slug}`} className={s.wr}>
                    <span className={s.wrText}>
                      <span className="h3" style={{ fontSize: "clamp(20px, 2vw, 28px)" }}>
                        {post.title}
                      </span>
                      <time dateTime={post.publishedAt} style={{ color: "var(--ink2)" }}>
                        {formatDate(post.publishedAt)}
                      </time>
                    </span>
                    <ArrowCircle />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <CtaPanel
        id="ct-h"
        title={fmt(t["team.closing_title"], { first })}
        lead={t["team.closing_lead"]}
        primary={{ label: t["team.closing_cta"], href: "/contact" }}
        email={email}
        flush={bands.length % 2 === 0}
      >
        {folio ? (
          <a href={portfolioUrl(folio)} className="btn bo" data-portfolio-link>
            {portfolioUrl(folio).replace(/^https?:\/\//, "")}
          </a>
        ) : null}
      </CtaPanel>
    </>
  );
}
