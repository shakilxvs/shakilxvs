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
import { getStrings } from "@/modules/site/site-queries";
import { fmt } from "@/modules/site/strings";
import { videoStill } from "@/components/cards/log-tile";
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

/** Loose text for comparing a title with a note: lower case, no punctuation or extra spaces. */
const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** A note whose text opens with its title: the note itself is the heading, shown once. */
const noteIsTitle = (post: LogPost) => post.type === "text" && plain(post.caption).startsWith(plain(post.title));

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
        poster={post.media ? cld(post.media.path, "f_auto,q_auto,w_1280,c_limit") : (videoStill(post.src, "w_1280,c_limit,f_auto,q_auto") ?? undefined)}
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
        {noteIsTitle(post) ? (
          <h1 id="pd-h" className={styles.noteBig}>
            {post.caption}
          </h1>
        ) : (
          <p className={styles.noteBig}>{post.caption}</p>
        )}
      </div>
    );
  }

  if (post.type === "audio") {
    return (
      <div className={styles.audioBox} role="img" aria-label={`${post.title}, voice memo`}>
        <div className={styles.audioRow}>
          <span className={`play ${styles.bigPlay}`}>
            <PlayIcon size={30} />
          </span>
          <Wave seed={post.id} scale={1.6} />
        </div>
        {post.duration ? (
          <div className={styles.slotNote}>
            <span>{post.duration}</span>
          </div>
        ) : null}
      </div>
    );
  }

  // Video without a file yet, or a photo without media: the ink clip frame, never a "placeholder" label.
  return (
    <div className={`${styles.pm} ${styles.clip}`} role="img" aria-label={`${post.title}, ${LOG_KIND_LABELS[post.type].toLowerCase()}`}>
      {post.type === "video" ? (
        <span className={`play ${styles.bigPlay}`}>
          <PlayIcon size={30} />
        </span>
      ) : null}
      {post.duration ? <span className={styles.dur}>{post.duration}</span> : null}
    </div>
  );
}

export default async function LogPostPage({ params }: Props) {
  const { id } = await params;
  const [post, around, t] = await Promise.all([getLogPost(id), getLogNeighbours(id), getStrings()]);
  if (!post || !around) notFound();
  const path = `/log/${post.id}`;
  const paragraphs = post.type === "text" ? [] : post.caption.split(/\n{2,}/).filter((p) => p.trim());
  const kind = LOG_KIND_LABELS[post.type];
  // Tags that only repeat the post's type ("note" on a Note) would sit right under the type chip.
  const tags = post.tags.filter((tag) => ![plain(kind), post.type].includes(plain(tag)));
  const titleInNote = noteIsTitle(post);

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
            <BackIcon /> {t["log.back"]}
          </Link>

          <div className={styles.dlg}>
            <div className={styles.mediaBox}>
              <Media post={post} />
            </div>
            <div className={styles.side}>
              <div className="tags">
                <span className="tag">{kind}</span>
              </div>
              {titleInNote ? null : (
                <h1 id="pd-h" className={`h3 ${styles.dTitle}`}>
                  {post.title}
                </h1>
              )}
              <p className={styles.when}>
                <time dateTime={post.postedAt}>{formatDate(post.postedAt)}</time>
                {post.place ? <span>{post.place}</span> : null}
              </p>
              {paragraphs.length ? (
                <div className={styles.caption}>
                  {paragraphs.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              ) : null}
              {tags.length ? (
                <ul className={styles.kws} aria-label={t["log.tags_aria"]}>
                  {tags.map((tag) => (
                    <li key={tag}>
                      <span className={styles.kw}>{tag}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              {/* Three slots, the counter always in the middle one; a missing link keeps its slot. */}
              <nav className={styles.nav} aria-label={t["log.more_aria"]}>
                <span className={styles.navSlot}>
                  {around.prev ? (
                    <Link
                      href={`/log/${around.prev.id}`}
                      className={styles.nb}
                      rel="prev"
                      aria-label={fmt(t["log.previous_aria"], { title: around.prev.title })}
                    >
                      <BackIcon /> {t["log.previous"]}
                    </Link>
                  ) : null}
                </span>
                <span className={styles.pos}>{fmt(t["log.position"], { position: around.position, total: around.total })}</span>
                <span className={`${styles.navSlot} ${styles.navEnd}`}>
                  {around.next ? (
                    <Link
                      href={`/log/${around.next.id}`}
                      className={styles.nb}
                      rel="next"
                      aria-label={fmt(t["log.next_aria"], { title: around.next.title })}
                    >
                      {t["log.next"]} <ArrowIcon size={18} />
                    </Link>
                  ) : null}
                </span>
              </nav>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
