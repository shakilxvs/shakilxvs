import Link from "next/link";
import { CldImage } from "@/components/ui/cld-image";
import { PlayIcon } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import type { LogPost } from "@/modules/log";

const WAVE = [18, 30, 44, 26, 38, 48, 34, 20, 40, 46, 28, 16, 36, 24];

/** Compact LogBook tile for the home page: photo, note, voice memo or video. */
export function LogTile({ post }: { post: LogPost }) {
  const href = `/log/${post.id}`;
  const sample = post.sample ? <span className="tag">Sample</span> : null;

  if (post.type === "text") {
    return (
      <Link href={href} className="lt lift pastel" style={{ ...pastel(2), padding: 28, justifyContent: "flex-end" }}>
        {post.sample ? (
          <span className="tag" style={{ background: "var(--surface)" }}>
            Sample
          </span>
        ) : null}
        <span className="d" style={{ fontWeight: 700, fontSize: 26, lineHeight: 1.2, letterSpacing: "-0.03em" }}>
          {post.title}
        </span>
      </Link>
    );
  }

  if (post.type === "audio") {
    return (
      <Link href={href} className="lt lift" style={{ background: "var(--surface)", padding: 24, justifyContent: "flex-end", gap: 18, boxShadow: "inset 0 0 0 1px var(--line)" }}>
        {sample}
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

  // Photo or video.
  return (
    <Link href={href} className="lt lift" style={{ background: "var(--tint)" }}>
      <span className="sr-only">
        {post.title}
        {post.type === "video" ? ", video" : ", photo"}
      </span>
      {sample}
      {post.media ? (
        <CldImage
          path={post.media.path}
          crop="c_fill,g_auto,ar_4:5"
          alt=""
          width={480}
          height={600}
          sizes="(max-width: 760px) 82vw, (max-width: 1100px) 45vw, 300px"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <span className="ph" style={{ flex: 1, borderRadius: "var(--r3)" }}>
          {post.type === "video" ? "Video" : "Photo"}
        </span>
      )}
      {post.type === "video" ? (
        <span className="play" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)" }}>
          <PlayIcon />
        </span>
      ) : null}
    </Link>
  );
}
