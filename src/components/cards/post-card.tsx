import Link from "next/link";
import { formatDate } from "@/lib/format";
import type { Post } from "@/modules/blog";
import { practiceName } from "@/modules/services";

/** Insight card: topic, title, date and read time. */
export function PostCard({ post, as: H = "h3" }: { post: Post; as?: "h2" | "h3" }) {
  return (
    <Link href={`/insights/${post.slug}`} className="ic lift">
      <span style={{ color: "var(--accent)", fontWeight: 700, fontSize: 15 }}>{practiceName(post.practice)}</span>
      <H className="h3" style={{ fontSize: 27 }}>
        {post.title}
      </H>
      <span style={{ marginTop: "auto", color: "var(--ink3)", fontSize: 14 }}>
        <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time> · {post.readMinutes} min read
      </span>
    </Link>
  );
}
