import type { Metadata } from "next";
import Link from "next/link";
import { WorkCard } from "@/components/cards/work-card";
import { JsonLd } from "@/components/seo/json-ld";
import { CtaPanel } from "@/components/ui/cta-panel";
import { FilterBar, type FilterOption } from "@/components/ui/filter-bar";
import { LogoStrip } from "@/components/ui/placeholders";
import { breadcrumbLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { listProjects } from "@/modules/projects";
import { listPractices } from "@/modules/services";
import s from "./work.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Work",
  description: "Selected work: websites, Shopify stores and custom software, live for real clients.",
  path: "/work",
});

export default async function WorkPage() {
  const [projects, practices] = await Promise.all([listProjects(), listPractices()]);

  // Practice filter, in nav order, only for practices that have projects.
  const options: FilterOption[] = [
    { value: "all", label: "All", count: projects.length },
    ...practices
      .map((p) => ({ value: p.slug, label: p.name, count: projects.filter((w) => w.practice === p.slug).length }))
      .filter((o) => o.count > 0),
  ];

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Work", path: "/work" },
        ])}
      />

      <section className="bgp hero" aria-labelledby="wk-h">
        <div className="w">
          <h1 id="wk-h" className="h1" style={{ maxWidth: "11ch" }}>
            <span className="lnw">
              <span className="ln">Selected</span>
            </span>
            <span className="lnw">
              <span className="ln">work</span>
            </span>
          </h1>
          <div className="hrow">
            <p className="lead" style={{ fontSize: "clamp(18px, 1.5vw, 21px)" }}>
              Sites, stores and software, live for real clients.
            </p>
            <Link href="/contact" className="btn bp">
              Start a project
            </Link>
          </div>

          <div className={s.filters}>
            <FilterBar label="Filter projects by practice" options={options} param="practice" target="#work-list" empty="#work-empty" />
          </div>

          <ul id="work-list" className={`wg ${s.grid}`}>
            {projects.map((p, i) => (
              <li key={p.slug} data-filter={p.practice}>
                <WorkCard project={p} as="h2" priority={i === 0} />
              </li>
            ))}
          </ul>
          <p id="work-empty" className={s.empty} hidden>
            No projects in this practice yet.
          </p>
        </div>
      </section>

      <LogoStrip title="Trusted by" />

      <CtaPanel title="Your project could be next." />
    </>
  );
}
