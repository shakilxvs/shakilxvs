import type { Metadata } from "next";
import Link from "next/link";
import { LogTile } from "@/components/cards/log-tile";
import { PostCard } from "@/components/cards/post-card";
import { PracticeCard } from "@/components/cards/practice-card";
import { WorkCard } from "@/components/cards/work-card";
import { HeroTabs } from "@/components/mocks/hero-tabs";
import { OpsConsoleMock, ParcelAppMock, StoreBagMock, SupportInboxMock } from "@/components/mocks/mocks";
import { JsonLd } from "@/components/seo/json-ld";
import { CldImage } from "@/components/ui/cld-image";
import { CtaPanel } from "@/components/ui/cta-panel";
import { ClientStrip, TestimonialSection } from "@/components/site/showcase";
import { DraftTag, PhotoSlot } from "@/components/ui/placeholders";
import { SectionHead } from "@/components/ui/section-head";
import { organizationLd, websiteLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { listLatestPosts } from "@/modules/blog";
import { listLatestLogPosts } from "@/modules/log";
import { getFounder } from "@/modules/people";
import { listFeaturedProjects } from "@/modules/projects";
import { getServiceExtras, listPractices } from "@/modules/services";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Software, stores and brands for growing teams",
    description: SITE.description,
    path: "/",
  }),
  // The home page uses the bare brand name; inner pages get "Page · shakilxvs".
  title: { absolute: "shakilxvs · Software, stores and brands for growing teams" },
};

const HERO_TABS = [
  { id: "platforms", label: "Platforms", url: "ops.example.com/today", pastel: 1, panel: <OpsConsoleMock /> },
  { id: "commerce", label: "Commerce", url: "store.example.com/bag", pastel: 2, panel: <StoreBagMock /> },
  { id: "ai", label: "AI & automation", url: "support.example.com/inbox", pastel: 4, panel: <SupportInboxMock /> },
  { id: "apps", label: "Apps", url: "Parcel, iOS and Android", pastel: 6, panel: <ParcelAppMock /> },
];

export default async function Home() {
  const [practices, projects, posts, log, founder, extras] = await Promise.all([
    listPractices(),
    listFeaturedProjects(3),
    listLatestPosts(3),
    listLatestLogPosts(4),
    getFounder(),
    getServiceExtras(),
  ]);

  return (
    <>
      <JsonLd data={[organizationLd(), websiteLd()]} />

      <section className="bgp hero" aria-labelledby="hero-h">
        <div className="w">
          <h1 id="hero-h" className="h1" style={{ maxWidth: "12ch" }}>
            <span className="lnw">
              <span className="ln">We build the</span>
            </span>
            <span className="lnw">
              <span className="ln">software your</span>
            </span>
            <span className="lnw">
              <span className="ln">business runs on.</span>
            </span>
          </h1>
          <div className="hrow">
            <p className="lead" style={{ fontSize: "clamp(18px, 1.5vw, 21px)" }}>
              A product and technology studio. Strategy, design and code in one team.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href="/contact" className="btn bp">
                Start a project
              </Link>
              <Link href="/work" className="btn bs">
                See our work
              </Link>
            </div>
          </div>
          <HeroTabs tabs={HERO_TABS} />
        </div>
      </section>

      <ClientStrip />

      <section className="bgp sec" aria-labelledby="pr-h" style={{ paddingTop: 0 }}>
        <div className="w">
          <SectionHead id="pr-h" title="Six practices. One team." lead="Pick one or combine a few." action={{ href: "/services", label: "All services" }} />
          <ul className="pg">
            {practices.map((p) => (
              <li key={p.slug}>
                <PracticeCard practice={p} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="sec" aria-labelledby="wk-h" style={{ background: "var(--bg2)" }}>
        <div className="w">
          <SectionHead id="wk-h" title="Selected work" lead="Recent sites and stores, live for real clients." action={{ href: "/work", label: "See all work" }} />
          <ul className="wg sw" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {projects.map((p) => (
              <li key={p.slug}>
                <WorkCard project={p} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <TestimonialSection />

      <section className="bgp sec" aria-labelledby="hw-h" style={{ paddingTop: 0 }}>
        <div className="w">
          <SectionHead id="hw-h" title="How we work" lead="Four steps, for a two-week fix or a year-long build." />
          <ol className="sq">
            {extras.process.map((s, i) => (
              <li key={s.title} className="rv">
                <div className="sn" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <h3 className="h3" style={{ margin: "16px 0 8px", fontSize: 26 }}>
                  {s.title}
                </h3>
                <p style={{ margin: 0, color: "var(--ink2)" }}>{s.text}</p>
              </li>
            ))}
          </ol>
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
            <p id="fd-h" className="d" style={{ margin: 0, fontWeight: 700, fontSize: "clamp(30px, 3.4vw, 50px)", lineHeight: 1.1, letterSpacing: "-0.04em" }}>
              We build what small teams use every day, and we stay after launch.
            </p>
            <p style={{ margin: 0 }}>
              <strong style={{ display: "block", fontSize: 18 }}>{founder.name}</strong>
              <span style={{ color: "var(--ink2)" }}>
                {founder.role}, {SITE.location.city}
              </span>
            </p>
            <Link href="/about" className="btn bs">
              About the studio
            </Link>
          </div>
        </div>
      </section>

      <section className="bgp sec" aria-labelledby="lg-h">
        <div className="w">
          <SectionHead id="lg-h" title="Off the clock" lead="Shakil's LogBook: photos, clips, notes and voice memos." action={{ href: "/log", label: "Open the LogBook" }} />
          <ul className="lg sw">
            {log.map((p) => (
              <li key={p.id}>
                <LogTile post={p} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {posts.length ? (
        <section className="sec" aria-labelledby="in-h" style={{ background: "var(--bg2)" }}>
          <div className="w">
            <SectionHead id="in-h" title="Insights" lead="Plain notes on building software." action={{ href: "/insights", label: "Read all insights" }} />
            <ul className="ig sw" style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {posts.map((p) => (
                <li key={p.slug}>
                  <PostCard post={p} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <CtaPanel />
    </>
  );
}
