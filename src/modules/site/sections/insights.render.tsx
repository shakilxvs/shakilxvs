import Link from "next/link";
import { keepDash } from "@/components/cards/post-card";
import { CldImage } from "@/components/ui/cld-image";
import { FilterBar } from "@/components/ui/filter-bar";
import { ArrowCircle } from "@/components/ui/icons";
import { PageHero } from "@/components/ui/page-hero";
import { pastel } from "@/components/ui/pastel";
import { listPostTopics, listPosts } from "@/modules/blog";
import { listPractices, practiceName, practicePastel } from "@/modules/services";
import { InsightCard } from "@/app/(site)/insights/_components/insight-card";
import styles from "@/app/(site)/insights/insights.module.css";
import type { InsightsHeroProps, InsightsListProps } from "./insights.defs";
import type { SectionComponent } from "./types";

const Hero: SectionComponent<InsightsHeroProps> = async ({ props: p, ctx }) => {
  const [latest] = await listPosts();
  return (
    <PageHero id={ctx.id("in-h")} title={p.title} lines={p.lines.length ? p.lines : undefined} maxWidth="13ch" lead={p.lead || undefined}>
      {latest ? (
        <Link href={`/insights/${latest.slug}`} className={`pastel lift ${styles.ft}`} style={pastel(practicePastel(latest.practice))}>
          <span className={styles.ftCopy}>
            <span className="tags">
              <span className={`tag ${styles.onSurface}`}>{p.latestLabel}</span>
              <span className={`tag ${styles.onSurface}`}>{practiceName(latest.practice)}</span>
            </span>
            <span className={`h2 ${styles.ftTitle}`}>{keepDash(latest.title)}</span>
            <span className={styles.ftMeta}>
              <ArrowCircle />
              <span>
                {latest.readMinutes} {p.readSuffix}
              </span>
            </span>
          </span>
          {latest.cover ? (
            <span className={styles.ftImg}>
              <CldImage
                path={latest.cover.path}
                crop="c_fill,g_auto,ar_16:10"
                alt=""
                width={1120}
                height={700}
                sizes="(max-width: 1000px) 90vw, 600px"
                priority
              />
            </span>
          ) : null}
        </Link>
      ) : null}
    </PageHero>
  );
};

const List: SectionComponent<InsightsListProps> = async ({ props: p, ctx }) => {
  const [posts, topics, practices] = await Promise.all([listPosts(), listPostTopics(), listPractices()]);

  // Topics in practice (nav) order; only those with articles.
  const count = new Map(topics.map((t) => [t.practice, t.count]));
  const options = [
    { value: "all", label: p.allLabel, count: posts.length },
    ...practices.filter((pr) => count.has(pr.slug)).map((pr) => ({ value: pr.slug, label: pr.name, count: count.get(pr.slug) ?? 0 })),
  ];
  const list = ctx.id("post-list");
  const empty = ctx.id("post-empty");

  return (
    <section className="sec" aria-labelledby={ctx.id("al-h")} style={{ background: "var(--bg2)" }}>
      <div className="w">
        <h2 id={ctx.id("al-h")} className="h2" style={{ marginBottom: 40 }}>
          {p.title}
        </h2>
        {options.length > 2 ? (
          <div className={styles.fbar}>
            <FilterBar label={p.filterLabel} options={options} param="topic" target={`#${list}`} empty={`#${empty}`} />
          </div>
        ) : null}
        <ul id={list} className={styles.grid}>
          {posts.map((post) => (
            <li key={post.slug} data-filter={post.practice}>
              <InsightCard post={post} />
            </li>
          ))}
        </ul>
        <p id={empty} className={styles.empty} hidden={posts.length > 0}>
          {p.empty}
        </p>
      </div>
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = { "insights.hero": Hero, "insights.list": List };
