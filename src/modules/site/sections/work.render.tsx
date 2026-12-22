import Link from "next/link";
import { WorkCard } from "@/components/cards/work-card";
import { FilterBar, type FilterOption } from "@/components/ui/filter-bar";
import { listProjects } from "@/modules/projects";
import { listPractices } from "@/modules/services";
import s from "@/app/(site)/work/work.module.css";
import type { SectionComponent } from "./types";
import type { WorkGridProps } from "./work.defs";

const Grid: SectionComponent<WorkGridProps> = async ({ props: p, ctx }) => {
  const [projects, practices] = await Promise.all([listProjects(), listPractices()]);

  // Practice filter, in nav order, only for practices that have projects.
  const options: FilterOption[] = [
    { value: "all", label: p.allLabel, count: projects.length },
    ...practices
      .map((pr) => ({ value: pr.slug, label: pr.name, count: projects.filter((w) => w.practice === pr.slug).length }))
      .filter((o) => o.count > 0),
  ];
  const list = ctx.id("work-list");
  const empty = ctx.id("work-empty");

  return (
    <section className={`bgp ${s.top}`} aria-labelledby={ctx.id("wk-h")}>
      <div className="w">
        <div className={s.head}>
          <h1 id={ctx.id("wk-h")} className={`h1 ${s.title}`}>
            {p.lines.map((line, i) => (
              <span key={i} className="lnw">
                <span className="ln">{line}</span>
              </span>
            ))}
          </h1>
          <p className={`lead ${s.lead}`}>{p.lead}</p>
        </div>

        {options.length > 2 ? (
          <div className={s.filters}>
            <FilterBar label={p.filterLabel} options={options} param="practice" target={`#${list}`} empty={`#${empty}`} />
          </div>
        ) : null}

        <ul id={list} className={`wg ${s.grid}`}>
          {projects.map((pr, i) => (
            <li key={pr.slug} data-filter={pr.practice}>
              <WorkCard project={pr} as="h2" priority={i === 0} />
            </li>
          ))}
        </ul>
        {/* Shown when a filter has no projects (or there are none yet): say so and offer the next step. */}
        <div id={empty} className={s.empty} hidden={projects.length > 0}>
          <p>{p.empty}</p>
          {p.primary.label && p.primary.href ? (
            <Link href={p.primary.href} className="btn bp">
              {p.primary.label}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = { "work.grid": Grid };
