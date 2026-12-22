import { TechLogo } from "@/components/tech/stack-strip";
import { findTech } from "@/modules/tech/registry";
import { ArrowIcon } from "@/components/ui/icons";
import { getSocialProfiles } from "@/modules/settings";
import type { SocialPresenceProps } from "./social.defs";
import s from "./social.module.css";
import type { SectionComponent } from "./types";

/** "github.com/shakilxvs" from a profile link: host without www, plus the path. */
function shortUrl(href: string): string {
  const u = new URL(href);
  return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}`;
}

/** The profiles from Settings as cards or a list. With no profiles it renders nothing. */
const SocialPresence: SectionComponent<SocialPresenceProps> = async ({ props: p, ctx }) => {
  const profiles = await getSocialProfiles();
  if (!profiles.length) return null;
  const headingId = ctx.id("so-h");
  return (
    <section className={`bgp sec ${s.root}`} aria-labelledby={p.title ? headingId : undefined} aria-label={p.title ? undefined : "Social profiles"}>
      <div className="w">
        {p.title ? (
          <h2 id={headingId} className="h2" style={{ margin: 0 }}>
            {p.title}
          </h2>
        ) : null}
        {p.lead ? <p className={s.lead}>{p.lead}</p> : null}
        <ul className={p.layout === "list" ? s.list : s.grid}>
          {profiles.map((x) => (
            <li key={x.href}>
              <a href={x.href} rel="me noopener" target="_blank" className={s.item} data-platform={x.platform}>
                {/* Always there, so the text lines up even for a profile with no logo. */}
                <span className={s.logo}>
                  <TechLogo tech={findTech(x.platform)} size={22} />
                </span>
                <span className={s.text}>
                  <span className={s.label}>{x.label}</span>
                  <span className={s.url}>{shortUrl(x.href)}</span>
                </span>
                <ArrowIcon size={20} className={s.arrow} />
                <span className={s.sr}> (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = {
  social_presence: SocialPresence as SectionComponent<never>,
};
