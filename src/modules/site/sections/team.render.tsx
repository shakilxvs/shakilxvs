import Link from "next/link";
import s from "@/app/(site)/team/team.module.css";
import { CldImage } from "@/components/ui/cld-image";
import { FilterBar } from "@/components/ui/filter-bar";
import { ArrowCircle } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { PhotoSlot } from "@/components/ui/placeholders";
import { SITE } from "@/lib/site";
import { disciplineName, listDisciplines, listPeople } from "@/modules/people";
import type { TeamDirectoryProps, TeamHeroProps, TeamJoinProps } from "./team.defs";
import type { SectionComponent } from "./types";

const Hero: SectionComponent<TeamHeroProps> = ({ props: p, ctx }) => (
  <section className="bgp hero" aria-labelledby={ctx.id("hero-h")}>
    <div className="w">
      <h1 id={ctx.id("hero-h")} className="h1" style={{ maxWidth: "12ch" }}>
        {p.lines.map((line, i) => (
          <span key={i} className="lnw">
            <span className="ln">{line}</span>
          </span>
        ))}
      </h1>
      <div className="hrow">
        <p className="lead" style={{ fontSize: "clamp(18px, 1.5vw, 21px)" }}>
          {p.lead}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          {p.primary.label && p.primary.href ? (
            <Link href={p.primary.href} className="btn bp">
              {p.primary.label}
            </Link>
          ) : null}
          {p.secondary.label && p.secondary.href ? (
            <Link href={p.secondary.href} className="btn bs">
              {p.secondary.label}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  </section>
);

const Directory: SectionComponent<TeamDirectoryProps> = async ({ props: p, ctx }) => {
  const [people, disciplines] = await Promise.all([listPeople(), listDisciplines()]);
  const founder = people.find((x) => x.isFounder);
  const members = people.filter((x) => !x.isFounder);
  const options = [
    { value: "all", label: p.allLabel, count: people.length },
    ...disciplines.map((d) => ({ value: d.slug, label: d.name, count: d.count })),
  ];
  return (
    <section className="sec" aria-labelledby={ctx.id("dir-h")} style={{ background: "var(--bg2)" }}>
      <div className="w">
        <div className="shd">
          <h2 id={ctx.id("dir-h")} className="h2">
            {p.title}
          </h2>
          <p className="lead">{p.lead}</p>
        </div>

        {disciplines.length > 1 ? (
          <div className={s.bar}>
            <FilterBar label={p.filterLabel} options={options} param="discipline" target="#team-list" />
          </div>
        ) : null}

        <ul id="team-list" role="list" className={s.grid}>
          {founder ? (
            <li className={s.wide} data-filter={founder.discipline}>
              <Link href={`/team/${founder.handle}`} className={`${s.founder} pastel lift`} style={pastel(1)}>
                {founder.photo ? (
                  <CldImage
                    path={founder.photo.path}
                    crop="c_fill,g_face,ar_4:5"
                    alt={founder.photo.alt}
                    width={680}
                    height={850}
                    sizes="(max-width: 760px) 200px, (max-width: 1000px) 280px, 340px"
                    className={s.portrait}
                  />
                ) : (
                  <PhotoSlot label={p.portraitLabel.replaceAll("{first}", founder.name.split(" ")[0])} />
                )}
                <div className={s.meta}>
                  <span className="tag" style={{ background: "var(--surface)" }}>
                    {p.founderTag}
                  </span>
                  <h3 className="h2" style={{ display: "block" }}>
                    {founder.name}
                  </h3>
                  <span style={{ fontSize: "clamp(18px, 1.5vw, 21px)", color: "var(--ink2)" }}>{founder.role}</span>
                  <span className={s.who}>
                    <span>@{founder.handle}</span>
                    <span style={{ color: "var(--ink2)" }}>{founder.location}</span>
                  </span>
                  <span className={s.more}>
                    {p.viewProfile}
                    <ArrowCircle />
                  </span>
                </div>
              </Link>
            </li>
          ) : null}

          {members.map((m) => (
            <li key={m.handle} className={s.member} data-filter={m.discipline}>
              <PhotoSlot label={p.memberPhotoLabel} ratio="1 / 1" />
              <div className={s.memberText}>
                <h3 className="h3" style={{ fontSize: 24 }}>
                  {m.name}
                </h3>
                <span style={{ color: "var(--ink2)" }}>{m.role}</span>
                <span className="tag">{disciplineName(m.discipline)}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const Join: SectionComponent<TeamJoinProps> = ({ props: p, ctx }) => (
  <section className="bgp sec" aria-labelledby={ctx.id("ct-h")}>
    <div className="w">
      <div className="cta dk">
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 24 }}>
          <h2 id={ctx.id("ct-h")} className="h1" style={{ fontSize: "clamp(44px, 6.4vw, 96px)", maxWidth: "11ch" }}>
            {p.title}
          </h2>
          <p className="lead">{p.lead}</p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          {p.primary.label && p.primary.href ? (
            <Link href={p.primary.href} className="btn bl">
              {p.primary.label}
            </Link>
          ) : null}
          {p.showEmail ? (
            <a href={`mailto:${SITE.email}`} className="btn bo">
              {SITE.email}
            </a>
          ) : null}
        </div>
      </div>
    </div>
  </section>
);

export const renderers: Record<string, SectionComponent<never>> = {
  "team.hero": Hero,
  "team.directory": Directory,
  "team.join": Join,
};
