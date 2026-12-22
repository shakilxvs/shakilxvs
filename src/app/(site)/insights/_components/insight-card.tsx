import Link from "next/link";
import { keepDash } from "@/components/cards/post-card";
import { CldImage } from "@/components/ui/cld-image";
import { ArrowCircle } from "@/components/ui/icons";
import { formatDate } from "@/lib/format";
import type { Post } from "@/modules/blog";
import { practiceName } from "@/modules/services";
import styles from "../insights.module.css";

/**
 * Insights card with its cover: topic, title, date and read time. Two up, so few posts still fill
 * a row; `wide` lays one card across the row, cover beside the text (a lone related article).
 */
export function InsightCard({ post, as: H = "h3", wide = false }: { post: Post; as?: "h2" | "h3"; wide?: boolean }) {
  return (
    <Link href={`/insights/${post.slug}`} className={`ic lift ${styles.card} ${wide ? styles.wide : ""}`.trim()}>
      {post.cover ? (
        <span className={styles.thumb}>
          <CldImage
            path={post.cover.path}
            crop="c_fill,g_auto,ar_16:9"
            alt=""
            width={960}
            height={540}
            sizes={wide ? "(max-width: 760px) 90vw, (max-width: 1280px) 46vw, 620px" : "(max-width: 760px) 90vw, (max-width: 1280px) 46vw, 580px"}
          />
        </span>
      ) : null}
      <span className={styles.cardBody}>
        <span className={styles.topic}>{practiceName(post.practice)}</span>
        <H className={`h3 ${styles.cardTitle}`}>{keepDash(post.title)}</H>
        {wide && post.excerpt ? <span className={styles.cardLead}>{post.excerpt}</span> : null}
        <span className={styles.icm}>
          <span className={styles.metaRow}>
            <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
            <span>{post.readMinutes} min read</span>
          </span>
          <ArrowCircle />
        </span>
      </span>
    </Link>
  );
}
