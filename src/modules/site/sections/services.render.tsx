import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowCircle } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { SectionHead } from "@/components/ui/section-head";
import { getServiceExtras, listPractices } from "@/modules/services";
import { MiniMock } from "@/app/(site)/services/_mocks";
import s from "@/app/(site)/services/services.module.css";
import { action } from "./home.render";
import type { HeadProps } from "./home.defs";
import type { ServicesHeroProps, ServicesModelsProps } from "./services.defs";
import type { SectionComponent } from "./types";

const icon = (d: ReactNode) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    {d}
  </svg>
);

const ICONS: Record<string, ReactNode> = {
  check: icon(
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 12l3 3 5-6" />
    </>,
  ),
  cycle: icon(
    <>
      <path d="M20 12a8 8 0 1 1-2.3-5.7" />
      <path d="M20 4v5h-5" />
    </>,
  ),
  chat: icon(<path d="M4 6h16v10H9l-5 4z" />),
};

const Hero: SectionComponent<ServicesHeroProps> = async ({ props: p, ctx }) => {
  const practices = await listPractices();
  return (
    <section className="bgp hero" aria-labelledby={ctx.id("sv-h")}>
      <div className="w">
        <h1 id={ctx.id("sv-h")} className="h1" style={{ maxWidth: "11ch" }}>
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

        <ul className={`pg ${s.grid}`} aria-label={p.gridLabel}>
          {practices.map((pr) => (
            <li key={pr.slug}>
              <Link href={`/services/${pr.slug}`} className={`pc pastel lift ${s.card}`} style={pastel(pr.pastel)}>
                <MiniMock slug={pr.slug} />
                <span className={s.cardBody}>
                  <span>
                    <span className="pcn">{pr.name}</span>
                    <span className="pcd">{pr.short}</span>
                  </span>
                  <ArrowCircle />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const Models: SectionComponent<ServicesModelsProps> = async ({ props: p, ctx }) => {
  const extras = await getServiceExtras();
  const models = [
    ...p.items.map((m) => ({ title: m.title, text: m.text, icon: ICONS[m.icon] ?? ICONS.check })),
    ...(p.showAdvisory ? [{ title: extras.advisory.title, text: extras.advisory.text, icon: ICONS.chat }] : []),
  ];
  return (
    <section className="sec" aria-labelledby={ctx.id("em-h")} style={{ background: "var(--bg2)" }}>
      <div className="w">
        <SectionHead id={ctx.id("em-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ul className={s.models}>
          {models.map((m, i) => (
            <li key={`${m.title}-${i}`} className={`${s.model} rv`}>
              <span className={s.modelIcon}>{m.icon}</span>
              <h3 className="h3">{m.title}</h3>
              <p style={{ margin: 0, color: "var(--ink2)" }}>{m.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const Process: SectionComponent<HeadProps> = async ({ props: p, ctx }) => {
  const extras = await getServiceExtras();
  return (
    <section className="bgp sec" aria-labelledby={ctx.id("hw-h")}>
      <div className="w">
        <SectionHead id={ctx.id("hw-h")} title={p.title} lead={p.lead || undefined} action={action(p.action)} />
        <ol className="sq">
          {extras.process.map((step, i) => (
            <li key={step.title} className="rv">
              <div className="sn" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </div>
              <h3 className="h3" style={{ margin: "16px 0 8px", fontSize: 26 }}>
                {step.title}
              </h3>
              <p style={{ margin: 0, color: "var(--ink2)" }}>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = {
  "services.hero": Hero,
  "services.models": Models,
  "services.process": Process,
};
