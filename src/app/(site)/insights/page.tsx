import Link from "next/link";
import { CldImage } from "@/components/ui/cld-image";
import { CtaPanel } from "@/components/ui/cta-panel";
import { FilterBar } from "@/components/ui/filter-bar";
import { ArrowCircle } from "@/components/ui/icons";
import { PageHero } from "@/components/ui/page-hero";
import { pastel } from "@/components/ui/pastel";
import { pageMetadata } from "@/lib/seo/metadata";
import { listPostTopics, listPosts } from "@/modules/blog";
import { listPractices, practiceName, practicePastel } from "@/modules/services";
import { InsightCard } from "./_components/insight-card";
import styles from "./insights.module.css";

export const metadata = pageMetadata({
  title: "Insights",
  description: "Plain notes on building software, commerce and growth. What we learn on real projects, written down.",
  path: "/insights",
});

export default async function InsightsPage() {
  const [posts, topics, practices] = await Promise.all([listPosts(), listPostTopics(), listPractices()]);
  const [latest] = posts;

  // Topics in practice (nav) order; only those with articles.
  const count = new Map(topics.map((t) => [t.practice, t.count]));
  const options = [
    { value: "all", label: "All", count: posts.length },
    ...practices.filter((p) => count.has(p.slug)).map((p) => ({ value: p.slug, label: p.name, count: count.get(p.slug) ?? 0 })),
  ];

  return (
    <>
      <PageHero id="in-h" title="Plain notes on building software." lines={["Plain notes on", "building software."]} maxWidth="13ch" lead="What we learn on real projects, written down.">
        {latest ? (
          <Link href={`/insights/${latest.slug}`} className={`pastel lift ${styles.ft}`} style={pastel(practicePastel(latest.practice))}>
            <span className={styles.ftCopy}>
              <span className="tags">
                <span className={`tag ${styles.onSurface}`}>Latest</span>
                <span className={`tag ${styles.onSurface}`}>{practiceName(latest.practice)}</span>
              </span>
              <span className={`h2 ${styles.ftTitle}`}>{latest.title}</span>
              <span className={styles.ftMeta}>
                <ArrowCircle />
                <span>{latest.readMinutes} min read</span>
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

      <section className="sec" aria-labelledby="al-h" style={{ background: "var(--bg2)" }}>
        <div className="w">
          <h2 id="al-h" className="h2" style={{ marginBottom: 40 }}>
            All articles
          </h2>
          {options.length > 2 ? (
            <div className={styles.fbar}>
              <FilterBar label="Filter articles by topic" options={options} param="topic" target="#post-list" empty="#post-empty" />
            </div>
          ) : null}
          <ul id="post-list" className={styles.grid}>
            {posts.map((post) => (
              <li key={post.slug} data-filter={post.practice}>
                <InsightCard post={post} />
              </li>
            ))}
          </ul>
          <p id="post-empty" className={styles.empty} hidden>
            No articles on this topic yet.
          </p>
        </div>
      </section>

      <CtaPanel />
    </>
  );
}
