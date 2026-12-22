import Link from "next/link";
import type { ReactNode } from "react";
import { LogTile } from "@/components/cards/log-tile";
import { PostCard } from "@/components/cards/post-card";
import { PracticeCard, practiceItemClass } from "@/components/cards/practice-card";
import { WorkCard, perRowOf, workGridClass } from "@/components/cards/work-card";
import { HeroTabs } from "@/components/mocks/hero-tabs";
import { OpsConsoleMock, ParcelAppMock, StoreBagMock, SupportInboxMock } from "@/components/mocks/mocks";
import { CldImage } from "@/components/ui/cld-image";
import { PhotoSlot } from "@/components/ui/placeholders";
import { SectionHead } from "@/components/ui/section-head";
import { ExplodedStack } from "@/components/tech/exploded-stack";
import { ProcessSteps } from "@/components/tech/process-steps";
import { stackKeys } from "@/modules/tech/fields";
import { SITE } from "@/lib/site";
import { listLatestPosts } from "@/modules/blog";
import { listLatestLogPosts } from "@/modules/log";
import { getFounder, listPeople } from "@/modules/people";
import { MemberCard } from "@/components/cards/member-card";
import teamCss from "@/app/(site)/team/team.module.css";
import { listFeaturedProjects } from "@/modules/projects";
import { getServiceExtras, listPractices } from "@/modules/services";
import type { LinkValue } from "../fields";
import { frameFor } from "@/lib/image-frame";
import {
  HERO_SPEED_FACTOR,
  type CountedHeadProps,
  type FounderOverride,
  type HeadProps,
  type HomeFounderProps,
  type HomeHeroProps,
  type HomeProcessProps,
  type HomeTeamProps,
} from "./home.defs";
import type { SectionComponent } from "./types";
import h from "./home.module.css";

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
            <div className={`hstack ${h.stack}`}>
              <ExplodedStack layers={layers} alt={p.diagramAlt} animate={p.animate} speed={HERO_SPEED_FACTOR[p.speed] ?? 1} />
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
    <section className={`bgp sec ${h.flush}`} aria-labelledby={ctx.id("pr-h")}>
      <div className="w">
        <SectionHead id={ctx.id("pr-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ul className="pg">
          {practices.map((pr, i) => (
            <li key={pr.slug} className={practiceItemClass}>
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
        <ul className={`wg sw ${workGridClass(projects.length)}`} style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {projects.map((pr) => (
            <li key={pr.slug}>
              <WorkCard project={pr} perRow={perRowOf(projects.length)} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const Process: SectionComponent<HomeProcessProps> = async ({ props: p, ctx }) => {
  const extras = await getServiceExtras();
  return (
    <section className={`bgp sec ${h.flush}`} aria-labelledby={ctx.id("hw-h")}>
      <div className="w">
        <SectionHead id={ctx.id("hw-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ProcessSteps steps={extras.process} drawings={drawingsOf(p.drawings)} />
      </div>
    </section>
  );
};

/** CMS drawings (stack fields) as plain logo keys. */
export const drawingsOf = (drawings: HomeProcessProps["drawings"] | undefined) =>
  (drawings ?? []).map((d) => ({ kind: d.kind, stack: stackKeys(d.stack) }));

/**
 * The founder the note shows: the Team profile, or the section's own photo, name and role when
 * "Use the Team profile" is off (an empty field there still falls back to the profile).
 */
export async function founderFor(p: FounderOverride) {
  const profile = await getFounder();
  if (p.useProfile !== false) return { photo: profile.photo, name: profile.name, role: `${profile.role}, ${SITE.location.city}` };
  return {
    photo: p.photo ?? profile.photo,
    name: p.name || profile.name,
    role: p.role || `${profile.role}, ${SITE.location.city}`,
  };
}

/** The founder portrait at 4:5, cut around the focus point when one is set. */
export function FounderPhoto({ photo }: { photo: Awaited<ReturnType<typeof founderFor>>["photo"] }) {
  if (!photo) return <PhotoSlot />;
  return (
    <CldImage
      path={photo.path}
      crop={frameFor(photo, "c_fill,g_face,ar_4:5")}
      alt={photo.alt}
      width={760}
      height={950}
      sizes="(max-width: 760px) 220px, (max-width: 1000px) 360px, 380px"
      className="photo"
      style={{ width: "100%", height: "auto", borderRadius: "var(--r3)", display: "block" }}
    />
  );
}

const Founder: SectionComponent<HomeFounderProps> = async ({ props: p, ctx }) => {
  const founder = await founderFor(p);
  return (
    <section className="sec" aria-labelledby={ctx.id("fd-h")} style={{ background: "var(--bg2)" }}>
      <div className="w fd">
        <FounderPhoto photo={founder.photo} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 28 }}>
          <p
            id={ctx.id("fd-h")}
            className="d"
            style={{ margin: 0, fontWeight: 700, fontSize: "clamp(30px, 3.4vw, 50px)", lineHeight: 1.1, letterSpacing: "-0.04em" }}
          >
            {p.quote}
          </p>
          <p style={{ margin: 0 }}>
            <strong style={{ display: "block", fontSize: 18 }}>{founder.name}</strong>
            <span style={{ color: "var(--ink2)" }}>{founder.role}</span>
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

/**
 * Who the home team section shows: the picked people in their order (only those listed on the
 * Team page), or everyone listed, in the Team order, up to `count`.
 */
export async function homeTeamMembers(p: Pick<HomeTeamProps, "members" | "count" | "showFounder">) {
  const listed = await listPeople();
  const picked = (p.members ?? []).map((m) => m.person).filter(Boolean);
  if (picked.length) return [...new Set(picked)].flatMap((h) => listed.filter((x) => x.handle === h));
  return listed.filter((x) => p.showFounder !== false || !x.isFounder).slice(0, Math.max(2, p.count || 6));
}

const Team: SectionComponent<HomeTeamProps> = async ({ props: p, ctx }) => {
  const members = await homeTeamMembers(p);
  // Shown automatically, one person is just the founder note again: leave it out. People the
  // owner picked always show.
  const picked = (p.members ?? []).some((m) => m.person);
  if (members.length === 0 || (!picked && members.length < 2)) return null;
  return (
    <section className="bgp sec" aria-labelledby={ctx.id("tm-h")} data-home-team>
      <div className="w">
        <SectionHead id={ctx.id("tm-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ul role="list" className={teamCss.grid}>
          {members.map((m) => (
            <li key={m.handle}>
              <MemberCard person={m} photoLabel="" />
            </li>
          ))}
        </ul>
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
        <ul className={`ig sw ${posts.length === 1 ? h.one : posts.length === 2 ? h.two : ""}`} style={{ listStyle: "none", margin: 0, padding: 0 }}>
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
  "home.team": Team,
  "home.log": Log,
  "home.insights": Insights,
};
