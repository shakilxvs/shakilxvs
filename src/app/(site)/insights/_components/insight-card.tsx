import Link from "next/link";
import { CldImage } from "@/components/ui/cld-image";
import { ArrowCircle } from "@/components/ui/icons";
import { formatDate } from "@/lib/format";
import type { Post } from "@/modules/blog";
import { practiceName } from "@/modules/services";
import styles from "../insights.module.css";

/** Insights card with its cover: topic, title, date and read time. Two up, so few posts still fill a row. */
export function InsightCard({ post, as: H = "h3" }: { post: Post; as?: "h2" | "h3" }) {
  return (
    <Link href={`/insights/${post.slug}`} className={`ic lift ${styles.card}`}>
      {post.cover ? (
        <span className={styles.thumb}>
          <CldImage
            path={post.cover.path}
            crop="c_fill,g_auto,ar_16:9"
            alt=""
            width={960}
            height={540}
            sizes="(max-width: 760px) 90vw, (max-width: 1280px) 46vw, 580px"
          />
        </span>
      ) : null}
      <span className={styles.topic}>{practiceName(post.practice)}</span>
      <H className={`h3 ${styles.cardTitle}`}>{post.title}</H>
      <span className={styles.icm}>
        <span className={styles.metaRow}>
          <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
          <span>{post.readMinutes} min read</span>
        </span>
        <ArrowCircle />
      </span>
    </Link>
  );
}
