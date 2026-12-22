import { Fragment } from "react";
import { Mark } from "@/components/brand/logo";
import { StackStrip } from "@/components/tech/stack-strip";
import { experienceDates } from "@/modules/people/experience-dates";
import { CLOUD_BASE } from "@/lib/cloudinary-cloud";
import { contactHref, contactLabel, visibleLinks, type PortfolioData, type PortfolioImage, type SectionKey } from "./data";
import { detectPlatform, displayUrl, PlatformIcon } from "./icons";
import type { FeaturedProject, PortfolioProfile } from "./queries";
import { resolveTheme, themeVars } from "./theme";
import s from "./view.module.css";

const img = (p: PortfolioImage | { path: string }, t: string) => `${CLOUD_BASE}/${t}/${p.path}`;

export type ViewProps = {
  data: PortfolioData;
  username: string;
  projects: Record<string, FeaturedProject>;
  /** Skills, technologies, experience and projects from the approved team profile. */
  profile?: PortfolioProfile | null;
  /** /team/<handle> link target, when the member is listed. */
  teamHref: string | null;
  /** The vCard download address. */
  vcardHref: string;
  /** Studio site origin, for the credit and case-study links. */
  siteOrigin: string;
  /** Editor preview: no tracking, links open in a new tab, scheme forced by the editor. */
  preview?: { scheme: "light" | "dark" };
  now?: Date;
};

function Arrow() {
  return (
    <svg className={s.arrow} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 17L17 7M9 7h8v8" />
    </svg>
  );
}

/**
 * One member's link page. Server-rendered on the public route and rendered live in the hub editor,
 * so what members see while editing is exactly what visitors get.
 */
export function PortfolioView({ data, username, projects, profile, teamHref, vcardHref, siteOrigin, preview, now }: ViewProps) {
  const theme = resolveTheme(data.theme);
  const links = visibleLinks(data.links, now);
  const contact = contactHref(data.contact);
  const work = data.featured.flatMap((f) => {
    if (f.kind === "project") {
      const p = projects[f.slug];
      return p ? [{ id: f.id, title: p.title, note: p.summary, href: `${siteOrigin}/work/${p.slug}`, image: p.image as PortfolioImage | null }] : [];
    }
    return [{ id: f.id, title: f.title, note: f.note, href: f.url || null, image: f.image }];
  });
  // Profile projects that aren't already in "Selected work".
  const featuredSlugs = new Set(data.featured.flatMap((f) => (f.kind === "project" ? [f.slug] : [])));
  const more = (profile?.projects ?? []).filter((p) => !p.workSlug || !featuredSlugs.has(p.workSlug));
  const [first, ...rest] = data.name.trim().split(/\s+/);
  const ext = preview ? { target: "_blank", rel: "noopener noreferrer" } : { rel: "noopener" };
  const meta = [data.title, data.location].filter(Boolean);
  const blocks: Record<SectionKey, React.ReactNode> = {
    contact: contact || data.vcard ? (
      <div className={s.actions}>
        {contact ? (
          <a className={s.primary} href={contact} data-pl="contact" {...(data.contact.kind === "email" ? {} : ext)}>
            {contactLabel(data.contact)}
          </a>
        ) : null}
        {data.vcard ? (
          <a className={s.secondary} href={vcardHref} data-pl="vcard" download={preview ? undefined : `${username}.vcf`}>
            Save contact
          </a>
        ) : null}
      </div>
    ) : null,
    socials: data.socials.length ? (
      <ul className={s.socials} aria-label="Elsewhere">
        {data.socials.map((x) => {
          const p = detectPlatform(x.url);
          return (
            <li key={x.id}>
              <a href={x.url} aria-label={p.name} title={p.name} data-pl={`s:${x.id}`} {...ext}>
                <PlatformIcon k={p.key} />
              </a>
            </li>
          );
        })}
      </ul>
    ) : null,
    links: links.length ? (
      <ul className={s.links} aria-label="Links">
        {links.map((l) => {
          const p = detectPlatform(l.url);
          return (
            <li key={l.id}>
              <a className={s.link} href={l.url} data-pl={l.id} {...(l.url.startsWith("mailto:") || l.url.startsWith("tel:") ? {} : ext)}>
                <span className={s.thumb} data-img={l.thumb ? "" : undefined}>
                  {l.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img(l.thumb, "c_fill,g_auto,w_112,h_112,f_auto,q_auto")} alt="" width={56} height={56} loading="lazy" />
                  ) : (
                    <PlatformIcon k={p.key} />
                  )}
                </span>
                <span className={s.text}>
                  <span className={s.label}>{l.label}</span>
                  <span className={s.url}>{displayUrl(l.url)}</span>
                </span>
                <Arrow />
              </a>
            </li>
          );
        })}
      </ul>
    ) : null,
    work: work.length ? (
      <section className={s.work} aria-labelledby={`${username}-work`}>
        <h2 id={`${username}-work`}>Selected work</h2>
        <ul>
          {work.map((w) => {
            const inner = (
              <>
                <span className={s.shot}>
                  {w.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img(w.image, "c_fill,g_north,w_560,h_420,f_auto,q_auto")} alt="" width={280} height={210} loading="lazy" />
                  ) : null}
                </span>
                <span className={s.wtitle}>{w.title}</span>
                {w.note ? <span className={s.wnote}>{w.note}</span> : null}
              </>
            );
            return (
              <li key={w.id}>
                {w.href ? (
                  <a href={w.href} data-pl={`w:${w.id}`} {...ext}>
                    {inner}
                  </a>
                ) : (
                  <div>{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    ) : null,
  };
  const sections = data.sections.filter((x) => !x.hidden).map((x) => x.key);

  return (
    <div
      className={s.pf}
      data-scheme={preview ? preview.scheme : theme.scheme}
      data-shape={theme.shape}
      data-fill={theme.fill}
      data-cover={data.cover ? "" : undefined}
      style={themeVars(theme) as React.CSSProperties}
      data-portfolio={preview ? undefined : username}
    >
      <main className={s.col} id="main">
        <header className={s.card}>
          {data.cover ? (
            // Cloudinary crops and encodes the cover; next/image adds nothing here.
            // eslint-disable-next-line @next/next/no-img-element
            <img className={s.cover} src={img(data.cover, "c_fill,g_auto,w_960,h_420,f_auto,q_auto")} alt={data.cover.alt} width={960} height={420} />
          ) : null}
          <div className={s.panel}>
            <h1 className={s.name}>
              <span>{first}</span>
              {rest.length ? <span>{rest.join(" ")}</span> : null}
            </h1>
            {meta.length ? (
              <p className={s.meta}>
                {meta.map((m) => (
                  <span key={m}>{m}</span>
                ))}
              </p>
            ) : null}
            {data.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={s.avatar} src={img(data.avatar, "c_fill,g_face,w_240,h_240,f_auto,q_auto")} alt={data.avatar.alt || data.name} width={120} height={120} />
            ) : (
              <span className={s.avatar} data-initial aria-hidden="true">
                {first?.[0]?.toUpperCase()}
              </span>
            )}
          </div>
        </header>

        {data.bio ? <p className={s.bio}>{data.bio}</p> : null}

        {sections.map((key) => (
          <Fragment key={key}>{blocks[key]}</Fragment>
        ))}

        {profile && (profile.skills.length || profile.technologies.length) ? (
          <section className={s.about} aria-labelledby={`${username}-skills`}>
            <h2 id={`${username}-skills`}>Skills</h2>
            {profile.skills.length ? (
              <ul className={s.skills} aria-label="Skills">
                {profile.skills.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            ) : null}
            <StackStrip items={profile.technologies} label="Technologies" size="sm" className={s.stack} />
          </section>
        ) : null}

        {profile?.experience.length ? (
          <section className={s.about} aria-labelledby={`${username}-exp`}>
            <h2 id={`${username}-exp`}>Experience</h2>
            <ol className={s.timeline}>
              {profile.experience.map((e, i) => (
                <li key={`${e.start}-${i}`}>
                  <span className={s.when}>{experienceDates(e)}</span>
                  <span className={s.role}>
                    {e.role}
                    {e.org ? <span className={s.org}> · {e.org}</span> : null}
                  </span>
                  {e.summary ? <span className={s.wnote}>{e.summary}</span> : null}
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {more.length ? (
          <section className={s.about} aria-labelledby={`${username}-projects`}>
            <h2 id={`${username}-projects`}>Projects</h2>
            <ul className={s.plist}>
              {more.map((p) => {
                const href = p.workSlug ? `${siteOrigin}/work/${p.workSlug}` : p.url;
                const inner = (
                  <>
                    <span className={s.role}>
                      {p.title}
                      {p.year ? <span className={s.org}> · {p.year}</span> : null}
                    </span>
                    {p.note ? <span className={s.wnote}>{p.note}</span> : null}
                  </>
                );
                return (
                  <li key={p.key}>
                    {href ? (
                      <a href={href} data-pl={`p:${p.key}`} {...ext}>
                        {inner}
                        <Arrow />
                      </a>
                    ) : (
                      <div>{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <footer className={s.foot}>
          {teamHref ? (
            <a href={teamHref} {...ext}>
              Studio profile
            </a>
          ) : null}
          <a className={s.credit} href={siteOrigin} {...ext}>
            <Mark size={18} />
            shakilxvs
          </a>
        </footer>
      </main>
    </div>
  );
}
