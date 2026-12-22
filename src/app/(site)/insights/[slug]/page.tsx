import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { CldImage } from "@/components/ui/cld-image";
import { CtaPanel } from "@/components/ui/cta-panel";
import { keepDash } from "@/components/cards/post-card";
import { BackIcon } from "@/components/ui/icons";
import { RichContent } from "@/components/ui/rich-content";
import { cldStatic } from "@/lib/cloudinary-loader";
import { formatDate } from "@/lib/format";
import { articleLd, breadcrumbLd } from "@/lib/seo/jsonld";
import { withEntitySeo } from "@/lib/seo/entity-seo";
import { pageMetadata } from "@/lib/seo/metadata";
import { getPost, listPostSlugs, listRelatedPosts } from "@/modules/blog";
import { getFounder } from "@/modules/people";
import { practiceName, practicePastel } from "@/modules/services";
import { getStrings } from "@/modules/site/site-queries";
import { InsightCard } from "../_components/insight-card";
import styles from "../insights.module.css";

type Props = { params: Promise<{ slug: string }> };

// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listPostSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return {};
  return pageMetadata(
    withEntitySeo(post.seo, {
      title: post.title,
      description: post.excerpt,
      path: `/insights/${post.slug}`,
      type: "article" as const,
      publishedTime: post.publishedAt,
      fileImage: true,
    }),
  );
}

export default async function InsightPage({ params }: Props) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();
  const [founder, related, t] = await Promise.all([getFounder(), listRelatedPosts(slug, 2), getStrings()]);

  const path = `/insights/${post.slug}`;
  const topic = practiceName(post.practice);
  const kickerStyle = { background: `color-mix(in srgb, var(--p${practicePastel(post.practice)}) var(--mix), var(--surface))` } as CSSProperties;

  return (
    <>
      <JsonLd
        data={[
          articleLd({
            title: post.title,
            path,
            description: post.excerpt,
            published: post.publishedAt,
            modified: post.updatedAt,
            image: post.cover ? cldStatic(post.cover.path) : undefined,
            section: topic,
          }),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Insights", path: "/insights" },
            { name: post.title, path },
          ]),
        ]}
      />

      {/* One column for the whole article: title, lead, byline, cover, body and tags share its left
          edge; the body keeps a shorter reading measure inside it. */}
      <article aria-labelledby="post-h">
        <header className={`bgp ${styles.head}`}>
          <div className="w">
            <div className={`${styles.col} ${styles.headCol}`}>
              <Link href="/insights" className={styles.bk}>
                <BackIcon /> {t["insight.back"]}
              </Link>
              <Link href={`/insights?topic=${post.practice}`} className={`kicker ${styles.kicker}`} style={kickerStyle}>
                {topic}
              </Link>
              <h1 id="post-h" className={`h1 up ${styles.title}`}>
                {keepDash(post.title)}
              </h1>
              <p className="lead">{post.excerpt}</p>
              {/* Avatar beside two lines (name, then date and read time), so a phone never strands one item. */}
              <div className={styles.byline}>
                {founder.photo ? (
                  <CldImage
                    path={founder.photo.path}
                    crop="c_fill,g_face,ar_1:1"
                    alt=""
                    width={88}
                    height={88}
                    sizes="44px"
                    className={styles.avatar}
                  />
                ) : null}
                <span className={styles.byText}>
                  <Link href={`/team/${founder.handle}`} className={styles.author}>
                    {founder.name}
                  </Link>
                  <span className={styles.byMeta}>
                    <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                    <span>
                      {post.readMinutes} {t["ui.min_read"]}
                    </span>
                  </span>
                </span>
              </div>
            </div>
            {post.cover ? (
              <div className={styles.col}>
                {/* Fills the column; a very small cover keeps its own width (left edge still shared). */}
                <figure className={styles.cover} style={post.cover.width < 560 ? { maxWidth: post.cover.width } : undefined}>
                  <CldImage
                    path={post.cover.path}
                    alt={post.cover.alt}
                    width={post.cover.width}
                    height={post.cover.height}
                    sizes="(max-width: 840px) 92vw, 760px"
                    priority
                  />
                </figure>
              </div>
            ) : null}
          </div>
        </header>

        <div className="w">
          <div className={styles.col}>
            <div className={styles.prose}>
              <RichContent value={post.body} />
              {post.tags.length ? (
                <ul className={styles.postTags} aria-label={t["insight.tags_aria"]}>
                  {post.tags.map((tag) => (
                    <li key={tag}>
                      <span className={styles.kw}>{tag}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        </div>
      </article>

      {related.length ? (
        <section className="sec" aria-labelledby="kr-h" style={{ background: "var(--bg2)" }}>
          <div className="w">
            <div className={`rv ${styles.krHead}`}>
              <h2 id="kr-h" className="h2">
                {t["insight.keep_reading"]}
              </h2>
              <Link href="/insights" className="btn bs">
                {t["insight.all"]}
              </Link>
            </div>
            <ul className={styles.grid}>
              {related.map((p) => (
                <li key={p.slug} className={related.length === 1 ? styles.full : undefined}>
                  <InsightCard post={p} wide={related.length === 1} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <CtaPanel />
    </>
  );
}
