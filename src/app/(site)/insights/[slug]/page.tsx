import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { CldImage } from "@/components/ui/cld-image";
import { CtaPanel } from "@/components/ui/cta-panel";
import { BackIcon } from "@/components/ui/icons";
import { SectionHead } from "@/components/ui/section-head";
import { cldStatic } from "@/lib/cloudinary-loader";
import { formatDate } from "@/lib/format";
import { articleLd, breadcrumbLd } from "@/lib/seo/jsonld";
import { withEntitySeo } from "@/lib/seo/entity-seo";
import { pageMetadata } from "@/lib/seo/metadata";
import { getPost, listPostSlugs, listRelatedPosts } from "@/modules/blog";
import { getFounder } from "@/modules/people";
import { practiceName, practicePastel } from "@/modules/services";
import { InsightCard } from "../_components/insight-card";
import { PostBody } from "../_components/post-body";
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
  const [founder, related] = await Promise.all([getFounder(), listRelatedPosts(slug, 2)]);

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

      <article aria-labelledby="post-h">
        <header className={`bgp ${styles.head}`}>
          <div className="w">
            <div className={`${styles.col} ${styles.headCol}`}>
              <Link href="/insights" className={styles.bk}>
                <BackIcon /> All insights
              </Link>
              <Link href={`/insights?topic=${post.practice}`} className={`kicker ${styles.kicker}`} style={kickerStyle}>
                {topic}
              </Link>
              <h1 id="post-h" className={`h1 up ${styles.title}`}>
                {post.title}
              </h1>
              <p className="lead">{post.excerpt}</p>
              <div className={styles.byline}>
                <Link href={`/team/${founder.handle}`} className={styles.author}>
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
                  <span>{founder.name}</span>
                </Link>
                <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                <span>{post.readMinutes} min read</span>
              </div>
            </div>
            {post.cover ? (
              <figure className={styles.cover} style={{ maxWidth: Math.min(960, post.cover.width) }}>
                <CldImage
                  path={post.cover.path}
                  alt={post.cover.alt}
                  width={post.cover.width}
                  height={post.cover.height}
                  sizes="(max-width: 1040px) 92vw, 960px"
                  priority
                />
              </figure>
            ) : null}
          </div>
        </header>

        <div className="w">
          <div className={styles.prose}>
            <PostBody blocks={post.blocks} />
            {post.tags.length ? (
              <ul className={styles.postTags} aria-label="Tags">
                {post.tags.map((t) => (
                  <li key={t}>
                    <span className={styles.kw}>{t}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </article>

      {related.length ? (
        <section className="sec" aria-labelledby="kr-h" style={{ background: "var(--bg2)" }}>
          <div className="w">
            <SectionHead id="kr-h" title="Keep reading" action={{ href: "/insights", label: "All insights" }} />
            <ul className={styles.grid}>
              {related.map((p) => (
                <li key={p.slug}>
                  <InsightCard post={p} />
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
