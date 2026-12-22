import Link from "next/link";
import type { ReactNode } from "react";
import { LogTile } from "@/components/cards/log-tile";
import { PostCard } from "@/components/cards/post-card";
import { PracticeCard } from "@/components/cards/practice-card";
import { WorkCard } from "@/components/cards/work-card";
import { HeroTabs } from "@/components/mocks/hero-tabs";
import { OpsConsoleMock, ParcelAppMock, StoreBagMock, SupportInboxMock } from "@/components/mocks/mocks";
import { CldImage } from "@/components/ui/cld-image";
import { DraftTag, PhotoSlot } from "@/components/ui/placeholders";
import { SectionHead } from "@/components/ui/section-head";
import { ExplodedStack } from "@/components/tech/exploded-stack";
import { ProcessStation } from "@/components/tech/glyphs";
import { stackKeys } from "@/modules/tech/fields";
import { SITE } from "@/lib/site";
import { listLatestPosts } from "@/modules/blog";
import { listLatestLogPosts } from "@/modules/log";
import { getFounder } from "@/modules/people";
import { listFeaturedProjects } from "@/modules/projects";
import { getServiceExtras, listPractices } from "@/modules/services";
import type { LinkValue } from "../fields";
import type { CountedHeadProps, HeadProps, HomeFounderProps, HomeHeroProps, HomeProcessProps } from "./home.defs";
import type { SectionComponent } from "./types";

/** A section head's button, or none when its label or link is empty. */
export const action = (a: LinkValue | undefined) => (a?.label && a.href ? { href: a.href, label: a.label } : undefined);

const MOCKS: Record<string, { id: string; panel: ReactNode }> = {
  ops: { id: "platforms", panel: <OpsConsoleMock /> },
  store: { id: "commerce", panel: <StoreBagMock /> },
  support: { id: "ai", panel: <SupportInboxMock /> },
  parcel: { id: "apps", panel: <ParcelAppMock /> },
};

const Hero: SectionComponent<HomeHeroProps> = ({ props: p, ctx }) => {
  const seen = new Set<string>();
  const tabs = p.tabs.map((t, i) => {
    const m = MOCKS[t.mock] ?? MOCKS.ops;
    const id = seen.has(m.id) ? `${m.id}-${i}` : m.id;
    seen.add(m.id);
    return { id, label: t.label, url: t.url, pastel: t.pastel, panel: m.panel };
  });
  const layers = (p.layers ?? []).map((l) => ({ ...l, stack: stackKeys(l.stack) }));
  return (
    <section className="bgp hero" aria-labelledby={ctx.id("hero-h")}>
      <div className="w">
        <div className={`htop${layers.length ? " has-stack" : ""}`}>
          <div className="hcopy">
            <h1 id={ctx.id("hero-h")} className="h1">
              {p.lines.map((line, i) => (
                <span key={i} className="lnw">
                  <span className="ln">{line}</span>
                </span>
              ))}
            </h1>
            <p className="lead">{p.lead}</p>
            <div className="hcta">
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
          {layers.length ? (
            <div className="hstack">
              <ExplodedStack layers={layers} alt={p.diagramAlt} pauseLabel={p.pauseLabel || "Pause"} playLabel={p.playLabel || "Play"} />
            </div>
          ) : null}
        </div>
        {tabs.length ? <HeroTabs tabs={tabs} /> : null}
      </div>
    </section>
  );
};

const Practices: SectionComponent<HeadProps> = async ({ props: p, ctx }) => {
  const practices = await listPractices();
  return (
    <section className="bgp sec" aria-labelledby={ctx.id("pr-h")} style={{ paddingTop: 0 }}>
      <div className="w">
        <SectionHead id={ctx.id("pr-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ul className="pg">
          {practices.map((pr, i) => (
            <li key={pr.slug}>
              <PracticeCard practice={pr} index={i} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const Work: SectionComponent<CountedHeadProps> = async ({ props: p, ctx }) => {
  const projects = await listFeaturedProjects(p.count);
  return (
    <section className="sec" aria-labelledby={ctx.id("wk-h")} style={{ background: "var(--bg2)" }}>
      <div className="w">
        <SectionHead id={ctx.id("wk-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ul className="wg sw" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {projects.map((pr) => (
            <li key={pr.slug}>
              <WorkCard project={pr} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const Process: SectionComponent<HomeProcessProps> = async ({ props: p, ctx }) => {
  const extras = await getServiceExtras();
  const drawings = p.drawings ?? [];
  return (
    <section className="bgp sec" aria-labelledby={ctx.id("hw-h")} style={{ paddingTop: 0 }}>
      <div className="w">
        <SectionHead id={ctx.id("hw-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ol className="sq">
          {extras.process.map((s, i) => {
            const d = drawings[i];
            return (
              <li key={s.title}>
                {d ? <ProcessStation kind={d.kind} stack={stackKeys(d.stack)} className="sqd" /> : null}
                <h3 className="h3 sqt">
                  <span className="sn" aria-hidden="true">
                    {i + 1}
                  </span>
                  {s.title}
                </h3>
                <p style={{ margin: 0, color: "var(--ink2)" }}>{s.text}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
};

const Founder: SectionComponent<HomeFounderProps> = async ({ props: p, ctx }) => {
  const founder = await getFounder();
  return (
    <section className="sec" aria-labelledby={ctx.id("fd-h")} style={{ background: "var(--bg2)" }}>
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
          {p.showDraftTag ? <DraftTag /> : null}
          <p
            id={ctx.id("fd-h")}
            className="d"
            style={{ margin: 0, fontWeight: 700, fontSize: "clamp(30px, 3.4vw, 50px)", lineHeight: 1.1, letterSpacing: "-0.04em" }}
          >
            {p.quote}
          </p>
          <p style={{ margin: 0 }}>
            <strong style={{ display: "block", fontSize: 18 }}>{founder.name}</strong>
            <span style={{ color: "var(--ink2)" }}>
              {founder.role}, {SITE.location.city}
            </span>
          </p>
          {p.action.label && p.action.href ? (
            <Link href={p.action.href} className="btn bs">
              {p.action.label}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
};

const Log: SectionComponent<CountedHeadProps> = async ({ props: p, ctx }) => {
  const log = await listLatestLogPosts(p.count);
  return (
    <section className="bgp sec" aria-labelledby={ctx.id("lg-h")}>
      <div className="w">
        <SectionHead id={ctx.id("lg-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ul className="lg sw">
          {log.map((post) => (
            <li key={post.id}>
              <LogTile post={post} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const Insights: SectionComponent<CountedHeadProps> = async ({ props: p, ctx }) => {
  const posts = await listLatestPosts(p.count);
  if (!posts.length) return null;
  return (
    <section className="sec" aria-labelledby={ctx.id("in-h")} style={{ background: "var(--bg2)" }}>
      <div className="w">
        <SectionHead id={ctx.id("in-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ul className="ig sw" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {posts.map((post) => (
            <li key={post.slug}>
              <PostCard post={post} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = {
  "home.hero": Hero,
  "home.practices": Practices,
  "home.work": Work,
  "home.process": Process,
  "home.founder": Founder,
  "home.log": Log,
  "home.insights": Insights,
};
