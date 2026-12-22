import type { Metadata } from "next";
import Link from "next/link";
import { PracticeCard } from "@/components/cards/practice-card";
import { JsonLd } from "@/components/seo/json-ld";
import { CldImage } from "@/components/ui/cld-image";
import { CtaPanel } from "@/components/ui/cta-panel";
import { pastel, type PastelIndex } from "@/components/ui/pastel";
import { ClientStrip } from "@/components/site/showcase";
import { DraftTag, PhotoSlot } from "@/components/ui/placeholders";
import { SectionHead } from "@/components/ui/section-head";
import { getShowPlaceholders } from "@/modules/settings";
import { breadcrumbLd, organizationLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { getFounder } from "@/modules/people";
import { listPractices } from "@/modules/services";
import s from "./about.module.css";

export const metadata: Metadata = pageMetadata({
  title: "About",
  description: `shakilxvs is a product and technology studio based in ${SITE.location.city}, ${SITE.location.country}, founded by ${SITE.founder.name}. One team from strategy to code.`,
  path: "/about",
});

/* Draft copy for the owner to edit or replace. Years stay as slots until he fills them. */
const STORY = [
  { title: "First client builds", text: "Software for small businesses, built one at a time." },
  { title: "shakilxvs takes shape", text: "Design, code and growth under one name." },
  { title: "Six practices, one team", text: "From first idea to launch and after." },
];

const PRINCIPLES: { title: string; text: string; pastel: PastelIndex }[] = [
  { title: "Outcomes over platforms", text: "We pick tools for the result, not the trend.", pastel: 1 },
  { title: "Working software early", text: "You see something real early, not a slide deck.", pastel: 2 },
  { title: "Write it down", text: "Decisions and handover notes in plain words.", pastel: 3 },
  { title: "You own everything", text: "Code, accounts and designs sit in your name.", pastel: 4 },
  { title: "Say when we're not the fit", text: "And point you to someone who is.", pastel: 6 },
];

export default async function AboutPage() {
  const showPlaceholders = await getShowPlaceholders();
  const [founder, practices] = await Promise.all([getFounder(), listPractices()]);

  return (
    <>
      <JsonLd
        data={[
          organizationLd(),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "About", path: "/about" },
          ]),
        ]}
      />

      <section className="bgp hero" aria-labelledby="ab-h">
        <div className="w">
          <h1 id="ab-h" className="h1" style={{ maxWidth: "12ch" }}>
            <span className="lnw">
              <span className="ln">A small studio</span>
            </span>
            <span className="lnw">
              <span className="ln">for serious</span>
            </span>
            <span className="lnw">
              <span className="ln">software.</span>
            </span>
          </h1>
          <div className="hrow">
            <p className="lead" style={{ fontSize: "clamp(18px, 1.5vw, 21px)" }}>
              Based in {SITE.location.city}. One team from strategy to code.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href="/contact" className="btn bp">
                Start a project
              </Link>
              <Link href="/team" className="btn bs">
                Meet the team
              </Link>
            </div>
          </div>
          <PhotoSlot label="Studio photo, 21:9" ratio="21 / 9" className={`${s.heroPhoto} up`} />
        </div>
      </section>

      {showPlaceholders ? (
        <section className="sec" aria-labelledby="st-h" style={{ background: "var(--bg2)" }}>
          <div className="w">
            <div className="shd">
              <h2 id="st-h" className="h2">
                How it started
              </h2>
              <div className={s.headAside}>
                <DraftTag />
                <p className="lead" style={{ marginBottom: 0 }}>
                  From freelance builds to a studio, one client at a time.
                </p>
              </div>
            </div>
            <ol className={s.story}>
              {STORY.map((beat) => (
                <li key={beat.title} className="rv">
                  <div className={s.year}>[Year]</div>
                  <h3 className="h3" style={{ margin: "16px 0 8px", fontSize: 26 }}>
                    {beat.title}
                  </h3>
                  <p style={{ margin: 0, color: "var(--ink2)" }}>{beat.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      <section className="bgp sec" aria-labelledby="pp-h">
        <div className="w">
          <div className="shd">
            <h2 id="pp-h" className="h2">
              What we hold to
            </h2>
            <div className={s.headAside}>
              <DraftTag />
              <p className="lead" style={{ marginBottom: 0 }}>
                Five rules for every project.
              </p>
            </div>
          </div>
          <ul className={s.principles}>
            {PRINCIPLES.map((p) => (
              <li key={p.title} className="pastel rv" style={pastel(p.pastel)}>
                <h3 className="h3">{p.title}</h3>
                <p style={{ margin: 0, color: "var(--ink2)" }}>{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bgp sec" aria-labelledby="px-h" style={{ paddingTop: 0 }}>
        <div className="w">
          <SectionHead id="px-h" title="Six practices. One team." lead="Use one, or combine a few." action={{ href: "/services", label: "All services" }} />
          <ul className="pg">
            {practices.map((p) => (
              <li key={p.slug}>
                <PracticeCard practice={p} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="sec" aria-labelledby="fd-h" style={{ background: "var(--bg2)" }}>
        <div className="w fd">
          {founder.photo ? (
            <CldImage
              path={founder.photo.path}
              crop="c_fill,g_face,ar_4:5"
              alt={founder.photo.alt}
              width={760}
              height={950}
              sizes="(max-width: 760px) 220px, (max-width: 1000px) 360px, 380px"
              className="photo"
              style={{ width: "100%", height: "auto", borderRadius: "var(--r3)", display: "block" }}
            />
          ) : (
            <PhotoSlot label="Founder photo, 4:5" />
          )}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
            <DraftTag />
            <h2 id="fd-h" className="d" style={{ margin: 0, fontWeight: 700, fontSize: "clamp(30px, 3.4vw, 50px)", lineHeight: 1.1, letterSpacing: "-0.04em" }}>
              We build what small teams use every day, and we stay after launch.
            </h2>
            <p style={{ margin: 0 }}>
              <strong style={{ display: "block", fontSize: 18 }}>{founder.name}</strong>
              <span style={{ color: "var(--ink2)" }}>
                {founder.role}, {SITE.location.city}
              </span>
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href={`/team/${founder.handle}`} className="btn bs">
                Read {founder.name.split(" ")[0]}&apos;s profile
              </Link>
              <Link href="/team" className="btn bs">
                Meet the team
              </Link>
            </div>
          </div>
        </div>
      </section>

      <ClientStrip />

      <section className="sec" aria-labelledby="jn-h" style={{ background: "var(--bg2)" }}>
        <div className={`w ${s.two}`}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 24 }}>
            <DraftTag />
            <h2 id="jn-h" className="h2">
              Remote-first, based in {SITE.location.city}
            </h2>
            <p className="lead">
              {SITE.location.timezone}. We agree overlap hours with every client at kickoff.
            </p>
            <Link href="/careers" className="btn bs">
              See open roles
            </Link>
          </div>
          <PhotoSlot label="Team photo, 3:2" ratio="3 / 2" />
        </div>
      </section>

      <CtaPanel title="Let's build something useful." />
    </>
  );
}
