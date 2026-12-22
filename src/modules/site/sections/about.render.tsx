import Link from "next/link";
import s from "@/app/(site)/about/about.module.css";
import t from "@/app/(site)/team/team.module.css";
import { MemberCard } from "@/components/cards/member-card";
import { PracticeCard } from "@/components/cards/practice-card";
import { CldImage } from "@/components/ui/cld-image";
import { pastel, type PastelIndex } from "@/components/ui/pastel";
import { DraftTag, PhotoSlot } from "@/components/ui/placeholders";
import { SectionHead } from "@/components/ui/section-head";
import { SITE } from "@/lib/site";
import { getFounder, listPeople } from "@/modules/people";
import { listPractices } from "@/modules/services";
import { getShowPlaceholders } from "@/modules/settings";
import type { AboutFounderProps, AboutHeroProps, AboutPrinciplesProps, AboutRemoteProps, AboutStoryProps } from "./about.defs";
import type { ImageValue } from "../fields";
import type { HeadProps } from "./home.defs";
import { action } from "./home.render";
import type { SectionComponent } from "./types";

/** A section photo cropped to a fixed frame, in place of the labelled slot. */
function Photo({ image, ratio, sizes, className = "", priority = false }: { image: NonNullable<ImageValue>; ratio: string; sizes: string; className?: string; priority?: boolean }) {
  return (
    <div className={className} style={{ aspectRatio: ratio, overflow: "hidden", borderRadius: "var(--r3)", background: "var(--tint)" }}>
      <CldImage
        path={image.path}
        alt={image.alt}
        width={image.width}
        height={image.height}
        sizes={sizes}
        priority={priority}
        style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
      />
    </div>
  );
}

const Hero: SectionComponent<AboutHeroProps> = ({ props: p, ctx }) => (
  <section className="bgp hero" aria-labelledby={ctx.id("ab-h")}>
    <div className="w">
      <h1 id={ctx.id("ab-h")} className="h1" style={{ maxWidth: "12ch" }}>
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
      {p.photo ? (
        <Photo image={p.photo} ratio="21 / 9" sizes="(max-width: 1240px) 94vw, 1200px" className={`${s.heroPhoto} up`} priority />
      ) : (
        <PhotoSlot label={p.photoLabel} ratio="21 / 9" className={`${s.heroPhoto} up`} />
      )}
    </div>
  </section>
);

/** Draft story beats: shown only while sample content is on (years are still slots). */
const Story: SectionComponent<AboutStoryProps> = async ({ props: p, ctx }) => {
  if (!(await getShowPlaceholders())) return null;
  return (
    <section className="sec" aria-labelledby={ctx.id("st-h")} style={{ background: "var(--bg2)" }}>
      <div className="w">
        <div className="shd">
          <h2 id={ctx.id("st-h")} className="h2">
            {p.title}
          </h2>
          <div className={s.headAside}>
            <DraftTag />
            <p className="lead" style={{ marginBottom: 0 }}>
              {p.lead}
            </p>
          </div>
        </div>
        <ol className={s.story}>
          {p.items.map((beat, i) => (
            <li key={i} className="rv">
              <div className={s.year}>{p.yearLabel}</div>
              <h3 className="h3" style={{ margin: "16px 0 8px", fontSize: 26 }}>
                {beat.title}
              </h3>
              <p style={{ margin: 0, color: "var(--ink2)" }}>{beat.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

const Principles: SectionComponent<AboutPrinciplesProps> = ({ props: p, ctx }) => (
  <section className="bgp sec" aria-labelledby={ctx.id("pp-h")}>
    <div className="w">
      <div className="shd">
        <h2 id={ctx.id("pp-h")} className="h2">
          {p.title}
        </h2>
        <div className={s.headAside}>
          <DraftTag />
          <p className="lead" style={{ marginBottom: 0 }}>
            {p.lead}
          </p>
        </div>
      </div>
      <ul className={s.principles}>
        {p.items.map((it, i) => (
          <li key={i} className="pastel rv" style={pastel(it.pastel as PastelIndex)}>
            <h3 className="h3">{it.title}</h3>
            <p style={{ margin: 0, color: "var(--ink2)" }}>{it.text}</p>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

const Practices: SectionComponent<HeadProps> = async ({ props: p, ctx }) => {
  const practices = await listPractices();
  return (
    <section className="bgp sec" aria-labelledby={ctx.id("px-h")} style={{ paddingTop: 0 }}>
      <div className="w">
        <SectionHead id={ctx.id("px-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ul className="pg">
          {practices.map((pr) => (
            <li key={pr.slug}>
              <PracticeCard practice={pr} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const Founder: SectionComponent<AboutFounderProps> = async ({ props: p, ctx }) => {
  const founder = await getFounder();
  const first = founder.name.split(" ")[0];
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
          <h2
            id={ctx.id("fd-h")}
            className="d"
            style={{ margin: 0, fontWeight: 700, fontSize: "clamp(30px, 3.4vw, 50px)", lineHeight: 1.1, letterSpacing: "-0.04em" }}
          >
            {p.quote}
          </h2>
          <p style={{ margin: 0 }}>
            <strong style={{ display: "block", fontSize: 18 }}>{founder.name}</strong>
            <span style={{ color: "var(--ink2)" }}>
              {founder.role}, {SITE.location.city}
            </span>
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {p.profileLabel ? (
              <Link href={`/team/${founder.handle}`} className="btn bs">
                {p.profileLabel.replaceAll("{first}", first)}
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
};

/** Team members other than the founder (who has the founder note above). Hidden when there are none. */
const Team: SectionComponent<HeadProps> = async ({ props: p, ctx }) => {
  const members = (await listPeople()).filter((m) => !m.isFounder);
  if (!members.length) return null;
  return (
    <section className="bgp sec" aria-labelledby={ctx.id("tm-h")}>
      <div className="w">
        <SectionHead id={ctx.id("tm-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ul role="list" className={t.grid}>
          {members.map((m) => (
            <li key={m.handle}>
              <MemberCard person={m} photoLabel={`Photo of ${m.name.split(" ")[0]}`} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const Remote: SectionComponent<AboutRemoteProps> = ({ props: p, ctx }) => (
  <section className="sec" aria-labelledby={ctx.id("jn-h")} style={{ background: "var(--bg2)" }}>
    <div className={`w ${s.two}`}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 24 }}>
        {p.showDraftTag ? <DraftTag /> : null}
        <h2 id={ctx.id("jn-h")} className="h2">
          {p.title}
        </h2>
        <p className="lead">{p.lead}</p>
        {p.action.label && p.action.href ? (
          <Link href={p.action.href} className="btn bs">
            {p.action.label}
          </Link>
        ) : null}
      </div>
      {p.photo ? (
        <Photo image={p.photo} ratio="3 / 2" sizes="(max-width: 900px) 92vw, 560px" />
      ) : (
        <PhotoSlot label={p.photoLabel} ratio="3 / 2" />
      )}
    </div>
  </section>
);

export const renderers: Record<string, SectionComponent<never>> = {
  "about.hero": Hero,
  "about.story": Story,
  "about.principles": Principles,
  "about.practices": Practices,
  "about.founder": Founder,
  "about.team": Team,
  "about.remote": Remote,
};
