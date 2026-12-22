import Link from "next/link";
import { CldImage } from "@/components/ui/cld-image";
import { PlayIcon } from "@/components/ui/icons";
import { formatDate } from "@/lib/format";
import { LOG_KIND_LABELS, type LogPost } from "@/modules/log";
import styles from "../log.module.css";

const W = [20, 34, 46, 28, 40, 50, 36, 22, 42, 48, 30, 18, 38, 44, 26, 34, 48, 32, 20, 28, 42, 36, 24, 30];

/** A decorative waveform, stable per post (no audio analysis; it only signals "voice memo"). */
export function Wave({ seed, scale = 1 }: { seed: string; scale?: number }) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const off = h % W.length;
  return (
    <span className={`wf ${styles.wf}`} aria-hidden="true">
      {W.map((_, j) => (
        <i key={j} style={{ height: Math.round(W[(j + off) % W.length] * scale) }} />
      ))}
    </span>
  );
}

/** Height for a given width, keeping the photo's real ratio. */
const heightFor = (m: { width: number; height: number }, w: number) => Math.round((w * m.height) / m.width);

const SIZES = "(max-width: 700px) 90vw, (max-width: 1040px) 45vw, 390px";

/** Feed card for one LogBook post. The whole card links to /log/[id]. */
export function LogCard({ post }: { post: LogPost }) {
  const href = `/log/${post.id}`;
  const meta = (
    <span className={styles.pmeta}>
      <span>
        {LOG_KIND_LABELS[post.type]}, <time dateTime={post.postedAt}>{formatDate(post.postedAt)}</time>
      </span>
      {post.sample ? <span className="tag">Sample</span> : null}
    </span>
  );

  if (post.type === "text") {
    return (
      <Link href={href} className={`lift ${styles.card} ${styles.note}`}>
        <span className={styles.pb}>
          <h2 className={styles.noteText}>{post.caption}</h2>
          {meta}
        </span>
      </Link>
    );
  }

  return (
    <Link href={href} className={`lift ${styles.card}`}>
      {post.type === "photo" || post.type === "video" ? (
        <span className={styles.pm} style={{ aspectRatio: post.media ? `${post.media.width} / ${post.media.height}` : "16 / 9" }}>
          {post.media ? <CldImage path={post.media.path} alt="" width={640} height={heightFor(post.media, 640)} sizes={SIZES} /> : null}
          {post.type === "video" ? (
            <span className={`play ${post.media ? styles.overlay : ""}`.trim()}>
              <PlayIcon />
            </span>
          ) : null}
          {post.media ? null : <span>{post.type === "video" ? "Video" : "Photo"}</span>}
          {post.type === "video" && post.duration ? <span className={styles.dur}>{post.duration}</span> : null}
        </span>
      ) : (
        <span className={styles.audio}>
          <span className="play">
            <PlayIcon />
          </span>
          <Wave seed={post.id} scale={0.9} />
          {post.duration ? <span className={styles.len}>{post.duration}</span> : null}
        </span>
      )}
      <span className={styles.pb}>
        <h2 className={styles.pt}>{post.title}</h2>
        {meta}
      </span>
    </Link>
  );
}
