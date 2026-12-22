import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WorkCard } from "@/components/cards/work-card";
import { JsonLd } from "@/components/seo/json-ld";
import { CldImage } from "@/components/ui/cld-image";
import { ArrowCircle, BackIcon } from "@/components/ui/icons";
import { DraftTag, PhotoSlot } from "@/components/ui/placeholders";
import { cldStatic } from "@/lib/cloudinary-loader";
import { formatDate } from "@/lib/format";
import { breadcrumbLd, personLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { listLatestPosts } from "@/modules/blog";
import { disciplineName, getPerson, listPersonHandles } from "@/modules/people";
import { getPortfolioForHandle } from "@/modules/portfolio/queries";
import { portfolioUrl } from "@/modules/portfolio/urls";
import { listFeaturedProjects } from "@/modules/projects";
import { getSiteSettings, getSocialProfiles } from "@/modules/settings";
import { getStrings } from "@/modules/site/site-queries";
import { fmt } from "@/modules/site/strings";
import s from "./profile.module.css";

type Props = { params: Promise<{ handle: string }> };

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
    description: fmt(t["team.meta_description"], { name: p.name, role: p.role.toLowerCase(), location: p.location }),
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
  // The studio's case studies and Insights are the founder's work; other members get theirs in Phase 6.
  const [projects, posts] = p.isFounder ? await Promise.all([listFeaturedProjects(3), listLatestPosts(3)]) : [[], []];
  const [folio, t, settings, studioProfiles] = await Promise.all([
    getPortfolioForHandle(p.handle),
    getStrings(),
    getSiteSettings(),
    p.isFounder ? getSocialProfiles() : Promise.resolve([]),
  ]);
  const email = settings.contactEmail;
  const sameAs = p.isFounder ? studioProfiles.map((x) => x.href) : p.socials.map((x) => x.href);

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
              sizes="(max-width: 760px) 240px, (max-width: 1000px) 360px, 420px"
              priority
              className={`${s.photo} rise`}
            />
          ) : (
            <PhotoSlot label={fmt(t["team.photo_missing"], { first })} className="rise" />
          )}
        </div>
      </section>

      <section className="sec" aria-labelledby="ab-h" style={{ background: "var(--bg2)" }}>
        <div className="w">
          <div className="shd">
            <h2 id="ab-h" className="h2">
              {t["team.about_title"]}
            </h2>
            <p className="lead">{fmt(t["team.about_lead"], { role: p.role, city: p.location.split(",")[0] })}</p>
          </div>
          <div className={s.ab}>
            <div className={s.bx}>
              {p.bioIsDraft ? <DraftTag /> : null}
              <p>{p.bio}</p>
            </div>
            <div className={s.bx}>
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
              {p.focusIsDraft ? <DraftTag>{t["team.focus_draft"]}</DraftTag> : null}
            </div>
          </div>
        </div>
      </section>

      {projects.length ? (
        <section className="bgp sec" aria-labelledby="wk-h">
          <div className="w">
            <div className="shd">
              <h2 id="wk-h" className="h2">
                {t["team.work_title"]}
              </h2>
              <p className="lead">{fmt(t["team.work_lead"], { first })}</p>
            </div>
            <ul className="wg sw" role="list">
              {projects.map((project) => (
                <li key={project.slug}>
                  <WorkCard project={project} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className="sec" aria-labelledby="wr-h" style={{ background: "var(--bg2)" }}>
        <div className="w">
          <div className="shd">
            <h2 id="wr-h" className="h2">
              {t["team.writing_title"]}
            </h2>
            <p className="lead">{t["team.writing_lead"]}</p>
          </div>
          {posts.length ? (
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
          ) : (
            <div className={s.emp}>
              <h3 className="h3" style={{ fontSize: 22 }}>
                {t["team.writing_empty"]}
              </h3>
              <Link href="/insights" className="btn bs">
                {t["team.writing_empty_cta"]}
              </Link>
            </div>
          )}
        </div>
      </section>

      <section className="bgp sec" aria-labelledby="ct-h">
        <div className="w">
          <div className="cta dk">
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 24 }}>
              <h2 id="ct-h" className="h1" style={{ fontSize: "clamp(44px, 6.4vw, 96px)", maxWidth: "11ch" }}>
                {fmt(t["team.closing_title"], { first })}
              </h2>
              <p className="lead">{t["team.closing_lead"]}</p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href="/contact" className="btn bl">
                {t["team.closing_cta"]}
              </Link>
              {email ? (
                <a href={`mailto:${email}`} className="btn bo">
                  {email}
                </a>
              ) : null}
              {folio ? (
                <a href={portfolioUrl(folio)} className="btn bs" data-portfolio-link>
                  {portfolioUrl(folio).replace(/^https?:\/\//, "")}
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
