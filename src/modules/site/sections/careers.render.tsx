import { HeroArt } from "@/components/tech/hero-art";
import { StackStrip } from "@/components/tech/stack-strip";
import { stackKeys } from "@/modules/tech/fields";
import Link from "next/link";
import type { ReactNode } from "react";
import s from "@/app/(site)/careers/careers.module.css";
import { GeneralApplication } from "@/app/(site)/careers/general-application";
import { FilterBar } from "@/components/ui/filter-bar";
import { KeepHyphens } from "@/components/ui/keep-hyphens";
import { ArrowCircle } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { departmentName, employmentLabel, listDepartments, listJobs, remoteLabel } from "@/modules/recruitment";
import { getShowPlaceholders, getSiteSettings } from "@/modules/settings";
import { getStrings } from "@/modules/site/site-queries";
import { pick } from "@/modules/site/strings";
import type { CareersApplyProps, CareersHeroProps, CareersHireProps, CareersRolesProps, CareersWorkProps } from "./careers.defs";
import type { SectionComponent } from "./types";

const Icon = ({ children }: { children: ReactNode }) => (
  <span className={s.icn}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      {children}
    </svg>
  </span>
);

const ICONS: Record<string, ReactNode> = {
  screen: (
    <>
      <rect x="3" y="4" width="18" height="14" rx="2" />
      <path d="M8 21h8" />
    </>
  ),
  doc: (
    <>
      <path d="M5 4h10l4 4v12H5z" />
      <path d="M9 12h6M9 16h4" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
    </>
  ),
  money: <path d="M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6" />,
};

const Tick = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
    <path d="M5 12l5 5 9-10" />
  </svg>
);

/** Same-page anchors stay plain links; anything else goes through next/link. */
const Btn = ({ href, className, children }: { href: string; className: string; children: ReactNode }) =>
  href.startsWith("#") ? (
    <a href={href} className={className}>
      {children}
    </a>
  ) : (
    <Link href={href} className={className}>
      {children}
    </Link>
  );

const Hero: SectionComponent<CareersHeroProps> = ({ props: p, ctx }) => (
  <section className={`bgp ${s.hero}`} aria-labelledby={ctx.id("hero-h")}>
    <div className={`w ${s.hs}`}>
      <div className={s.col}>
        <h1 id={ctx.id("hero-h")} className="h1">
          {p.lines.map((line, i) => (
            <span key={i} className="lnw">
              <span className="ln">{line}</span>
            </span>
          ))}
        </h1>
        <p className="lead" style={{ fontSize: "clamp(18px, 1.5vw, 21px)", margin: 0 }}>
          {p.lead}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          {p.primary.label && p.primary.href ? (
            <Btn href={p.primary.href} className="btn bp">
              {p.primary.label}
            </Btn>
          ) : null}
          {p.secondary.label && p.secondary.href ? (
            <Btn href={p.secondary.href} className="btn bs">
              {p.secondary.label}
            </Btn>
          ) : null}
        </div>
      </div>

      {p.art === "hub" ? (
        <div className={`${s.hub} pastel rise`} style={pastel(1)}>
          <div className="fr" role="img" aria-label={p.hubLabel}>
            <div className={s.hubHead} aria-hidden="true">
              <strong style={{ font: "700 16px/1 var(--font-display)" }}>{p.hubTitle}</strong>
              {p.hubTag ? <span className="tag">{p.hubTag}</span> : null}
            </div>
            <div className={s.hubBody} aria-hidden="true">
              <div style={{ font: "700 22px/1.2 var(--font-display)", letterSpacing: "-0.02em", marginBottom: 4 }}>{p.hubWelcome}</div>
              <div style={{ color: "var(--ink3)", marginBottom: 14 }}>{p.hubSubtitle}</div>
              {p.checklist.map((c, i) => (
                <div key={i} className={s.check}>
                  {c.status === "done" ? (
                    <span className={`${s.box} ${s.boxOn}`}>
                      <Tick />
                    </span>
                  ) : (
                    <span className={s.box} />
                  )}
                  <span style={{ flex: 1 }}>{c.text}</span>
                  {c.status === "done" ? <span className="pill p-ok">{p.doneLabel}</span> : null}
                  {c.status === "today" ? <span className="pill p-a">{p.todayLabel}</span> : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : p.art !== "none" ? (
        <div className="hart">
          <HeroArt kind={p.art} stack={stackKeys(p.artStack)} />
        </div>
      ) : null}
    </div>
  </section>
);

const Work: SectionComponent<CareersWorkProps> = ({ props: p, ctx }) => {
  const tools = stackKeys(p.tools);
  return (
    <section className="sec" aria-labelledby={ctx.id("hw-h")} style={{ background: "var(--bg2)" }}>
      <div className="w">
        <div className="shd">
          <h2 id={ctx.id("hw-h")} className="h2">
            {p.title}
          </h2>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12 }}>
            <p className="lead" style={{ margin: 0 }}>
              {p.lead}
            </p>
          </div>
        </div>
        <ul className={s.cards} role="list">
          {p.cards
            .filter((c) => !c.sampleOnly)
            .map((c, i) => (
              <li key={i} className={s.card}>
                <Icon>{ICONS[c.icon] ?? ICONS.screen}</Icon>
                <h3 className="h3" style={{ fontSize: 22 }}>
                  {c.title}
                </h3>
                <p>{c.text}</p>
              </li>
            ))}
        </ul>
        {tools.length ? (
          <div className={s.tools}>
            <h3 className={s.toolsTitle}>{p.toolsTitle}</h3>
            <StackStrip items={tools} label={p.toolsTitle} />
          </div>
        ) : null}
      </div>
    </section>
  );
};

const Roles: SectionComponent<CareersRolesProps> = async ({ props: p, ctx }) => {
  const [jobs, allDepartments, strings] = await Promise.all([listJobs(), listDepartments(), getStrings()]);
  // Only teams with open roles become chips; one team alone needs no filter.
  const departments = allDepartments.filter((d) => d.count > 0);
  const options = [
    { value: "all", label: p.allLabel, count: jobs.length },
    ...departments.map((d) => ({ value: d.slug, label: departmentName(d.slug, strings), count: d.count })),
  ];
  return (
    <section id="roles" className="bgp sec" aria-labelledby={ctx.id("ro-h")}>
      <div className="w">
        <div className="shd">
          <h2 id={ctx.id("ro-h")} className="h2">
            {p.title}
          </h2>
          <p className="lead">{jobs.length ? p.leadOpen : p.leadNone}</p>
        </div>

        {jobs.length ? (
          <>
            {departments.length > 1 ? (
              <div className={s.rolesFilter}>
                <FilterBar label={p.filterLabel} options={options} param="team" target="#roles-list" empty="#roles-empty" />
              </div>
            ) : null}
            <ul id="roles-list" role="list" className={s.jl}>
              {jobs.map((j) => (
                <li key={j.slug} data-filter={j.department}>
                  <Link href={`/careers/${j.slug}`} className={s.jr}>
                    <div className={s.jrText}>
                      <h3 className="h3" style={{ fontSize: "clamp(22px, 2.4vw, 32px)" }}>
                        <KeepHyphens text={j.title} />
                      </h3>
                      <span className="tags">
                        <span className="tag">{departmentName(j.department, strings)}</span>
                        <span className="tag">{remoteLabel(j.remote, strings)}</span>
                        <span className="tag">{employmentLabel(j.employmentType, strings)}</span>
                      </span>
                    </div>
                    <ArrowCircle />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <div id="roles-empty" className={s.emp} hidden={jobs.length > 0}>
          <h3 className="h3" style={{ fontSize: 24 }}>
            {jobs.length ? p.emptyFiltered : p.emptyNone}
          </h3>
          {p.emptyAction.label && p.emptyAction.href ? (
            <Btn href={p.emptyAction.href} className="btn bs">
              {p.emptyAction.label}
            </Btn>
          ) : null}
        </div>
      </div>
    </section>
  );
};

const Hire: SectionComponent<CareersHireProps> = ({ props: p, ctx }) => (
  <section className="sec" aria-labelledby={ctx.id("hi-h")} style={{ background: "var(--bg2)" }}>
    <div className="w">
      <div className="shd">
        <h2 id={ctx.id("hi-h")} className="h2">
          {p.title}
        </h2>
        <p className="lead">{p.lead}</p>
      </div>
      <ol className="sq">
        {p.steps.map((step, i) => (
          <li key={i}>
            <div className="sn" aria-hidden="true">
              {i + 1}
            </div>
            <h3 className="h3" style={{ fontSize: 24, marginTop: 12 }}>
              {step.title}
            </h3>
            <p style={{ margin: "8px 0 0", color: "var(--ink2)", fontSize: 16.5 }}>{step.text}</p>
          </li>
        ))}
      </ol>
    </div>
  </section>
);

const Apply: SectionComponent<CareersApplyProps> = async ({ props: p, ctx }) => {
  const [settings, departments, slots, strings] = await Promise.all([getSiteSettings(), listDepartments(), getShowPlaceholders(), getStrings()]);
  return (
    <section id="apply" className="bgp sec" aria-labelledby={ctx.id("ga-h")} style={{ scrollMarginTop: 80 }}>
      <div className={`w ${s.ga}`}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 20 }}>
          <h2 id={ctx.id("ga-h")} className="h2">
            {p.title}
          </h2>
          <p className="lead" style={{ margin: 0 }}>
            {p.lead}
          </p>
        </div>
        <GeneralApplication
          disciplines={departments.map((d) => ({ value: d.slug, label: departmentName(d.slug, strings) }))}
          replyWindow={settings.replyWindow}
          showPlaceholders={slots}
          labels={pick(strings, "careers.general.")}
        />
      </div>
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = {
  "careers.hero": Hero,
  "careers.work": Work,
  "careers.roles": Roles,
  "careers.hire": Hire,
  "careers.apply": Apply,
};
