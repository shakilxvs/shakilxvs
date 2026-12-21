import type { Metadata } from "next";
import Link from "next/link";
import { CldImage } from "@/components/ui/cld-image";
import { FilterBar } from "@/components/ui/filter-bar";
import { ArrowCircle } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { PhotoSlot } from "@/components/ui/placeholders";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { disciplineName, listDisciplines, listPeople } from "@/modules/people";
import s from "./team.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Team",
  description: "The people behind shakilxvs. Led by Shakil Ahmed in Dhaka, working with clients worldwide.",
  path: "/team",
});

export default async function TeamPage() {
  const [people, disciplines] = await Promise.all([listPeople(), listDisciplines()]);
  const founder = people.find((p) => p.isFounder);
  const members = people.filter((p) => !p.isFounder);
  const options = [
    { value: "all", label: "All", count: people.length },
    ...disciplines.map((d) => ({ value: d.slug, label: d.name, count: d.count })),
  ];

  return (
    <>
      <section className="bgp hero" aria-labelledby="hero-h">
        <div className="w">
          <h1 id="hero-h" className="h1" style={{ maxWidth: "12ch" }}>
            <span className="lnw">
              <span className="ln">The people</span>
            </span>
            <span className="lnw">
              <span className="ln">behind the work.</span>
            </span>
          </h1>
          <div className="hrow">
            <p className="lead" style={{ fontSize: "clamp(18px, 1.5vw, 21px)" }}>
              Led by {SITE.founder.name} in {SITE.location.city}. Working with clients worldwide.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href={`/team/${SITE.founder.handle}`} className="btn bp">
                Meet {SITE.founder.name.split(" ")[0]}
              </Link>
              <Link href="/careers" className="btn bs">
                Open roles
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="sec" aria-labelledby="dir-h" style={{ background: "var(--bg2)" }}>
        <div className="w">
          <div className="shd">
            <h2 id="dir-h" className="h2">
              Team
            </h2>
            <p className="lead">Member profiles appear once each person publishes theirs.</p>
          </div>

          {disciplines.length > 1 ? (
            <div className={s.bar}>
              <FilterBar label="Filter by discipline" options={options} param="discipline" target="#team-list" />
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
                    <PhotoSlot label={`Portrait of ${founder.name.split(" ")[0]}`} />
                  )}
                  <div className={s.meta}>
                    <span className="tag" style={{ background: "var(--surface)" }}>
                      Founder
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
                      View profile
                      <ArrowCircle />
                    </span>
                  </div>
                </Link>
              </li>
            ) : null}

            {members.map((m) => (
              <li key={m.handle} className={s.member} data-filter={m.discipline}>
                <PhotoSlot label="Photo slot" ratio="1 / 1" />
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

      <section className="bgp sec" aria-labelledby="ct-h">
        <div className="w">
          <div className="cta dk">
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 24 }}>
              <h2 id="ct-h" className="h1" style={{ fontSize: "clamp(44px, 6.4vw, 96px)", maxWidth: "11ch" }}>
                Want to join?
              </h2>
              <p className="lead">See open roles and how we hire.</p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href="/careers" className="btn bl">
                See careers
              </Link>
              <a href={`mailto:${SITE.email}`} className="btn bo">
                {SITE.email}
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
