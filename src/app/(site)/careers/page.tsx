import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FilterBar } from "@/components/ui/filter-bar";
import { ArrowCircle } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { DraftTag } from "@/components/ui/placeholders";
import { getSiteSettings } from "@/modules/settings";
import { pageMetadata } from "@/lib/seo/metadata";
import { departmentName, employmentLabel, HIRING_STEPS, listDepartments, listJobs, remoteLabel } from "@/modules/recruitment";
import s from "./careers.module.css";
import { GeneralApplication } from "./general-application";

export const metadata: Metadata = pageMetadata({
  title: "Careers",
  description: "Remote roles at shakilxvs, led from Dhaka. See open roles, how we hire, or send a general application.",
  path: "/careers",
});

const Icon = ({ children }: { children: ReactNode }) => (
  <span className={s.icn}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      {children}
    </svg>
  </span>
);

const Tick = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
    <path d="M5 12l5 5 9-10" />
  </svg>
);

export default async function CareersPage() {
  const settings = await getSiteSettings();
  const showPlaceholders = settings.showPlaceholders;
  const [jobs, departments] = await Promise.all([listJobs(), listDepartments()]);
  const samples = jobs.some((j) => j.sample);
  const options = [
    { value: "all", label: "All", count: jobs.length },
    ...departments.map((d) => ({ value: d.slug, label: d.name, count: d.count })),
  ];

  return (
    <>
      <section className={`bgp ${s.hero}`} aria-labelledby="hero-h">
        <div className={`w ${s.hs}`}>
          <div className={s.col}>
            <h1 id="hero-h" className="h1">
              <span className="lnw">
                <span className="ln">Build real</span>
              </span>
              <span className="lnw">
                <span className="ln">products</span>
              </span>
              <span className="lnw">
                <span className="ln">with us.</span>
              </span>
            </h1>
            <p className="lead" style={{ fontSize: "clamp(18px, 1.5vw, 21px)", margin: 0 }}>
              Remote roles, led from Dhaka.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <a href="#roles" className="btn bp">
                See open roles
              </a>
              <a href="#apply" className="btn bs">
                General application
              </a>
            </div>
          </div>

          <div className={`${s.hub} pastel rise`} style={pastel(1)}>
            <div className="fr" role="img" aria-label="Sample preview of the team hub: a first-week checklist">
              <div className={s.hubHead} aria-hidden="true">
                <strong style={{ font: "700 16px/1 var(--font-display)" }}>Team hub</strong>
                <span className="tag">Sample</span>
              </div>
              <div className={s.hubBody} aria-hidden="true">
                <div style={{ font: "700 22px/1.2 var(--font-display)", letterSpacing: "-0.02em", marginBottom: 4 }}>Welcome, [name]</div>
                <div style={{ color: "var(--ink3)", marginBottom: 14 }}>Your first week</div>
                <div className={s.check}>
                  <span className={`${s.box} ${s.boxOn}`}>
                    <Tick />
                  </span>
                  <span style={{ flex: 1 }}>Sign your contract</span>
                  <span className="pill p-ok">Done</span>
                </div>
                <div className={s.check}>
                  <span className={`${s.box} ${s.boxOn}`}>
                    <Tick />
                  </span>
                  <span style={{ flex: 1 }}>Set up your accounts</span>
                  <span className="pill p-ok">Done</span>
                </div>
                <div className={s.check}>
                  <span className={s.box} />
                  <span style={{ flex: 1 }}>Meet the team</span>
                  <span className="pill p-a">Today</span>
                </div>
                <div className={s.check}>
                  <span className={s.box} />
                  <span style={{ flex: 1 }}>Ship a first task</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec" aria-labelledby="hw-h" style={{ background: "var(--bg2)" }}>
        <div className="w">
          <div className="shd">
            <h2 id="hw-h" className="h2">
              How we work
            </h2>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12 }}>
              <p className="lead" style={{ margin: 0 }}>
                Small teams, clear goals, real clients.
              </p>
              <DraftTag />
            </div>
          </div>
          <ul className={s.cards} role="list">
            <li className={s.card}>
              <Icon>
                <rect x="3" y="4" width="18" height="14" rx="2" />
                <path d="M8 21h8" />
              </Icon>
              <h3 className="h3" style={{ fontSize: 22 }}>
                Real products
              </h3>
              <p>Software clients run their business on.</p>
            </li>
            <li className={s.card}>
              <Icon>
                <path d="M5 4h10l4 4v12H5z" />
                <path d="M9 12h6M9 16h4" />
              </Icon>
              <h3 className="h3" style={{ fontSize: 22 }}>
                Written first
              </h3>
              <p>Plans and decisions live in writing.</p>
            </li>
            <li className={s.card}>
              <Icon>
                <circle cx="12" cy="12" r="9" />
                <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
              </Icon>
              <h3 className="h3" style={{ fontSize: 22 }}>
                Remote
              </h3>
              <p>Work from where you are.{showPlaceholders ? " [Overlap hours] with Dhaka." : null}</p>
            </li>
            {showPlaceholders ? (
              <li className={s.card}>
                <Icon>
                  <path d="M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6" />
                </Icon>
                <h3 className="h3" style={{ fontSize: 22 }}>
                  Pay and benefits
                </h3>
                <p>[Pay band] and [Benefits], set per role.</p>
              </li>
            ) : null}
          </ul>
        </div>
      </section>

      <section id="roles" className="bgp sec" aria-labelledby="ro-h">
        <div className="w">
          <div className="shd">
            <h2 id="ro-h" className="h2">
              Open roles
            </h2>
            <p className="lead">
              {samples
                ? "Sample listings until hiring opens."
                : jobs.length
                  ? "Roles we are hiring for now."
                  : "None open right now. A general application still reaches us."}
            </p>
          </div>

          {jobs.length ? (
            <>
              <div className={s.bar}>
                <FilterBar label="Filter by department" options={options} param="team" target="#roles-list" empty="#roles-empty" />
              </div>
              <ul id="roles-list" role="list" className={s.jl}>
                {jobs.map((j) => (
                  <li key={j.slug} data-filter={j.department}>
                    <Link href={`/careers/${j.slug}`} className={s.jr}>
                      <div className={s.jrText}>
                        <h3 className="h3" style={{ fontSize: "clamp(22px, 2.4vw, 32px)" }}>
                          {j.title}
                        </h3>
                        <span className="tags">
                          <span className="tag">{departmentName(j.department)}</span>
                          <span className="tag">{remoteLabel(j.remote)}</span>
                          <span className="tag">{employmentLabel(j.employmentType)}</span>
                          {j.sample ? <span className="tag">Sample</span> : null}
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
              {jobs.length ? "No roles in this team right now." : "No open roles right now."}
            </h3>
            <a href="#apply" className="btn bs">
              Send a general application
            </a>
          </div>
        </div>
      </section>

      <section className="sec" aria-labelledby="hi-h" style={{ background: "var(--bg2)" }}>
        <div className="w">
          <div className="shd">
            <h2 id="hi-h" className="h2">
              How we hire
            </h2>
            <p className="lead">Four steps. You hear back at each one.</p>
          </div>
          <ol className="sq">
            {HIRING_STEPS.map((step, i) => (
              <li key={step.title}>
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

      <section id="apply" className="bgp sec" aria-labelledby="ga-h" style={{ scrollMarginTop: 80 }}>
        <div className={`w ${s.ga}`}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 20 }}>
            <h2 id="ga-h" className="h2">
              No role fits?
            </h2>
            <p className="lead" style={{ margin: 0 }}>
              Send a general application. We keep it for the next opening.
            </p>
          </div>
          <GeneralApplication
            disciplines={departments.map((d) => ({ value: d.slug, label: d.name }))}
            replyWindow={settings.replyWindow}
            showPlaceholders={showPlaceholders}
          />
        </div>
      </section>
    </>
  );
}
