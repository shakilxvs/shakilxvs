import Link from "next/link";
import { formatDate } from "@/lib/format";
import type { Post } from "@/modules/blog";
import { practiceName } from "@/modules/services";

/**
 * A title with each spaced dash tied to the word before it ("Here — And" → "Here\u00A0— And"),
 * so a line never starts with a dash.
 */
export function keepDash(title: string): string {
  return title.replace(/\s+([\u2013\u2014])/g, "\u00A0$1");
}

/** Insight card: topic, title, date and read time. */
export function PostCard({ post, as: H = "h3" }: { post: Post; as?: "h2" | "h3" }) {
  return (
    <Link href={`/insights/${post.slug}`} className="ic lift">
      <span style={{ color: "var(--accent)", fontWeight: 700, fontSize: 15 }}>{practiceName(post.practice)}</span>
      {/* "pretty" rather than the heading default "balance": balance wraps early and leaves the card half empty. */}
      <H className="h3" style={{ fontSize: 27, textWrap: "pretty" }}>
        {keepDash(post.title)}
      </H>
      <span style={{ marginTop: "auto", color: "var(--ink3)", fontSize: 14 }}>
        <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time> · {post.readMinutes} min read
      </span>
    </Link>
  );
}
