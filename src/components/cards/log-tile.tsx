import Image from "next/image";
import Link from "next/link";
import { CldImage } from "@/components/ui/cld-image";
import { PlayIcon } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { normalizeCloudUrl } from "@/lib/cloudinary-cloud";
// The pure types file, not the module index: a shared card should not pull in the server queries.
import { LOG_KIND_LABELS, type LogPost } from "@/modules/log/types";
import s from "./log-tile.module.css";

const WAVE = [18, 30, 44, 26, 38, 48, 34, 20, 40, 46, 28, 16, 36, 24];

/**
 * A still frame of a Cloudinary video (`…/video/upload/…/clip.mp4`): the same asset delivered as
 * an image from its first frame, with `transform` (crop and size) applied. Null for any other source.
 */
export function videoStill(src: string | undefined, transform: string): string | null {
  if (!src) return null;
  const m = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)([^?#]+?)(\.[a-z0-9]{2,5})?(?:[?#].*)?$/i.exec(normalizeCloudUrl(src.trim()));
  return m ? `${m[1]}so_0,${transform}/${m[2]}.jpg` : null;
}

/** Compact LogBook tile for the home page: photo, note, voice memo or video. */
export function LogTile({ post }: { post: LogPost }) {
  const href = `/log/${post.id}`;

  if (post.type === "text") {
    return (
      <Link href={href} className="lt lift pastel" style={{ ...pastel(2), padding: 28, justifyContent: "flex-end" }}>
        <span className="d" style={{ fontWeight: 700, fontSize: 26, lineHeight: 1.2, letterSpacing: "-0.03em" }}>
          {post.title}
        </span>
      </Link>
    );
  }

  if (post.type === "audio") {
    return (
      <Link href={href} className="lt lift" style={{ background: "var(--surface)", padding: 24, justifyContent: "flex-end", gap: 18, boxShadow: "inset 0 0 0 1px var(--line)" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span className="play">
            <PlayIcon />
          </span>
          <span className="wf" aria-hidden="true">
            {WAVE.map((h, i) => (
              <i key={i} style={{ height: h }} />
            ))}
          </span>
        </span>
        <span style={{ color: "var(--ink2)", fontSize: 15 }}>
          {post.title}, voice memo{post.duration ? `, ${post.duration}` : ""}
        </span>
      </Link>
    );
  }

  // A video with no poster shows its first frame when the file is on Cloudinary. With no picture
  // at all, a dark "clip" tile carries the title, so the tile never reads as an empty slot.
  const still = post.type === "video" && !post.media ? videoStill(post.src, "c_fill,g_auto,ar_4:5,w_600,f_auto,q_auto") : null;
  if (!post.media && !still) {
    return (
      <Link href={href} className={`lt lift ${s.clip}`}>
        {post.type === "video" ? (
          <span className={`play ${s.center}`}>
            <PlayIcon />
          </span>
        ) : null}
        <span className={s.foot}>
          <span className={s.title}>{post.title}</span>
          <span className={s.meta}>
            {LOG_KIND_LABELS[post.type]}
            {post.duration ? <span className={s.dur}>{post.duration}</span> : null}
          </span>
        </span>
      </Link>
    );
  }

  // Photo, or a video with a poster or a still.
  return (
    <Link href={href} className="lt lift" style={{ background: "var(--tint)" }}>
      <span className="sr-only">
        {post.title}
        {post.type === "video" ? ", video" : ", photo"}
      </span>
      {post.media ? (
        <CldImage
          path={post.media.path}
          crop="c_fill,g_auto,ar_4:5"
          alt=""
          width={480}
          height={600}
          sizes="(max-width: 760px) 82vw, (max-width: 1100px) 45vw, 300px"
          className={s.fill}
        />
      ) : still ? (
        <Image src={still} alt="" width={600} height={750} unoptimized className={s.fill} />
      ) : null}
      {post.type === "video" ? (
        <span className={`play ${s.center}`}>
          <PlayIcon />
        </span>
      ) : null}
    </Link>
  );
}
