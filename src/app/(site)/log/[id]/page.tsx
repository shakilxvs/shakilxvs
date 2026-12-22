import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { CldImage } from "@/components/ui/cld-image";
import { ArrowIcon, BackIcon, PlayIcon } from "@/components/ui/icons";
import { cld } from "@/lib/cloudinary-loader";
import { formatDate } from "@/lib/format";
import { breadcrumbLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { LOG_KIND_LABELS, getLogNeighbours, getLogPost, listLogPostIds, type LogPost } from "@/modules/log";
import { Wave } from "../_components/log-card";
import styles from "../log.module.css";

type Props = { params: Promise<{ id: string }> };

// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listLogPostIds()).map((id) => ({ id }));
}

/** First sentence-ish of the caption, for the meta description. */
function describe(post: LogPost) {
  const text = post.caption.replace(/\s+/g, " ").trim();
  return text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, "")}...` : text;
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const post = await getLogPost(id);
  if (!post) return {};
  return pageMetadata({
    title: post.title,
    description: describe(post),
    path: `/log/${post.id}`,
    type: "article",
    publishedTime: post.postedAt,
    noindex: post.sample,
    fileImage: true,
  });
}

function Media({ post }: { post: LogPost }) {
  if (post.type === "photo" && post.media) {
    const width = 1200;
    return (
      <CldImage
        path={post.media.path}
        alt={post.media.alt}
        width={width}
        height={Math.round((width * post.media.height) / post.media.width)}
        sizes="(max-width: 860px) 92vw, 680px"
        priority
        className={styles.photo}
      />
    );
  }

  if (post.type === "video" && post.src) {
    return (
      <video
        className={styles.player}
        controls
        preload="none"
        playsInline
        src={post.src}
        poster={post.media ? cld(post.media.path, "f_auto,q_auto,w_1280,c_limit") : undefined}
        aria-label={post.title}
      />
    );
  }

  if (post.type === "audio" && post.src) {
    return (
      <div className={styles.audioBox}>
        <Wave seed={post.id} scale={1.6} />
        <audio controls preload="none" src={post.src} aria-label={post.title} style={{ width: "100%" }} />
      </div>
    );
  }

  if (post.type === "text") {
    return (
      <div className={styles.noteBox}>
        <p className={styles.noteBig}>{post.caption}</p>
      </div>
    );
  }

  if (post.type === "audio") {
    return (
      <div className={styles.audioBox} role="img" aria-label="Placeholder: voice memo plays here once uploaded">
        <div className={styles.audioRow}>
          <span className={`play ${styles.bigPlay}`}>
            <PlayIcon size={30} />
          </span>
          <Wave seed={post.id} scale={1.6} />
        </div>
        <div className={styles.slotNote}>
          <span>Voice memo plays here once uploaded</span>
          {post.duration ? <span>{post.duration}</span> : null}
        </div>
      </div>
    );
  }

  // Video without a file yet, or a photo without media.
  const label = post.type === "video" ? "Clip plays here once uploaded" : "Photo shows here once uploaded";
  return (
    <div className={styles.pm} role="img" aria-label={`Placeholder: ${label}`}>
      {post.type === "video" ? (
        <span className={`play ${styles.bigPlay}`}>
          <PlayIcon size={30} />
        </span>
      ) : null}
      <span>{label}</span>
      {post.duration ? <span className={styles.dur}>{post.duration}</span> : null}
    </div>
  );
}

export default async function LogPostPage({ params }: Props) {
  const { id } = await params;
  const [post, around] = await Promise.all([getLogPost(id), getLogNeighbours(id)]);
  if (!post || !around) notFound();
  const path = `/log/${post.id}`;
  const paragraphs = post.type === "text" ? [] : post.caption.split(/\n{2,}/).filter((t) => t.trim());

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "LogBook", path: "/log" },
          { name: post.title, path },
        ])}
      />
      <section className="bgp" aria-labelledby="pd-h" style={{ padding: "32px 0 clamp(88px, 10vw, 140px)" }}>
        <div className="w">
          <Link href="/log" className={styles.bk}>
            <BackIcon /> Back to LogBook
          </Link>

          <div className={styles.dlg}>
            <div className={styles.mediaBox}>
              <Media post={post} />
            </div>
            <div className={styles.side}>
              <div className="tags">
                <span className="tag">{LOG_KIND_LABELS[post.type]}</span>
                {post.sample ? <span className="tag">Sample</span> : null}
              </div>
              <h1 id="pd-h" className={`h3 ${styles.dTitle}`}>
                {post.title}
              </h1>
              <p className={styles.when}>
                <time dateTime={post.postedAt}>{formatDate(post.postedAt)}</time>
                {post.place ? <span>{post.place}</span> : null}
              </p>
              {paragraphs.length ? (
                <div className={styles.caption}>
                  {paragraphs.map((t, i) => (
                    <p key={i}>{t}</p>
                  ))}
                </div>
              ) : null}
              {post.tags.length ? (
                <ul className={styles.kws} aria-label="Tags">
                  {post.tags.map((t) => (
                    <li key={t}>
                      <span className={styles.kw}>{t}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              <nav className={styles.nav} aria-label="More posts">
                {around.prev ? (
                  <Link href={`/log/${around.prev.id}`} className={styles.nb} rel="prev" aria-label={`Previous post: ${around.prev.title}`}>
                    <BackIcon /> Previous
                  </Link>
                ) : (
                  <span className={`${styles.nb} ${styles.nbOff}`} aria-hidden="true">
                    <BackIcon /> Previous
                  </span>
                )}
                <span className={styles.pos}>
                  {around.position} of {around.total}
                </span>
                {around.next ? (
                  <Link href={`/log/${around.next.id}`} className={styles.nb} rel="next" aria-label={`Next post: ${around.next.title}`}>
                    Next <ArrowIcon size={18} />
                  </Link>
                ) : (
                  <span className={`${styles.nb} ${styles.nbOff}`} aria-hidden="true">
                    Next <ArrowIcon size={18} />
                  </span>
                )}
              </nav>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
