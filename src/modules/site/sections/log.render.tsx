import { CldImage } from "@/components/ui/cld-image";
import { FilterBar } from "@/components/ui/filter-bar";
import { cropStep } from "@/lib/image-frame";
import { LOG_TYPES, countLogPosts, getLogProfile, listLogPosts, type LogType } from "@/modules/log";
import { LogCard } from "@/app/(site)/log/_components/log-card";
import { Masonry } from "@/app/(site)/log/_components/masonry";
import styles from "@/app/(site)/log/log.module.css";
import type { LogFeedProps } from "./log.defs";
import type { SectionComponent } from "./types";

/** Bar heights for the cover band's waveform (0–1), fixed so the band is the same on every render. */
const BARS = Array.from({ length: 72 }, (_, i) => 0.16 + 0.84 * Math.abs(Math.sin(i * 0.41) * Math.cos(i * 0.13 + 0.6)));

/** The LogBook's own cover when no photo is set: a dotted plate with a soft voice-memo waveform. */
function Band() {
  return (
    <div className={`${styles.cov} ${styles.band}`} aria-hidden="true">
      {/* Bars as boxes, not a stretched SVG: they keep their width and rounded ends at any size. */}
      <span className={styles.bandWave}>
        {BARS.map((h, i) => (
          <span key={i} style={{ height: `${Math.round(h * 100)}%` }} />
        ))}
      </span>
    </div>
  );
}

const Feed: SectionComponent<LogFeedProps> = async ({ props: p, ctx }) => {
  const [profile, posts, counts] = await Promise.all([getLogProfile(), listLogPosts(), countLogPosts()]);
  const labels: Record<LogType, string> = { photo: p.photoLabel, video: p.videoLabel, text: p.textLabel, audio: p.audioLabel };
  const options = [
    { value: "all", label: p.allLabel, count: counts.all },
    // Only types that have posts, so the filter never offers an empty view.
    ...LOG_TYPES.filter((t) => counts[t] > 0).map((t) => ({ value: t, label: labels[t], count: counts[t] })),
  ];
  // The header counts the same posts the feed and the "All" chip show (newest first, so the last is the oldest).
  const total = counts.all;
  const since = posts.length ? new Date(posts[posts.length - 1].postedAt).getUTCFullYear() : null;
  const feed = ctx.id("log-feed");
  const empty = ctx.id("log-empty");

  return (
    <section aria-labelledby={ctx.id("lg-h")} style={{ padding: "32px 0 clamp(88px, 10vw, 140px)" }}>
      <div className="w">
        {p.cover ? (
          <div className={`${styles.cov} ${styles.photoCov}`}>
            <CldImage
              path={p.cover.path}
              crop={cropStep(p.cover, 4)}
              alt={p.cover.alt}
              width={1600}
              height={400}
              sizes="(max-width: 1440px) 92vw, 1296px"
              priority
            />
          </div>
        ) : (
          <Band />
        )}

        <div className={styles.pf}>
          <CldImage
            path={profile.avatar.path}
            crop="c_fill,g_face,ar_1:1"
            alt={profile.avatar.alt}
            width={336}
            height={336}
            sizes="(max-width: 860px) 128px, 168px"
            priority
            className={styles.av}
          />
          <div className={styles.who}>
            <h1 id={ctx.id("lg-h")} className={`h1 ${styles.name}`}>
              {profile.name}
            </h1>
            <p className={styles.handle}>
              <strong>{profile.handle}</strong>
              <span className={styles.stats}>
                <span>{p.bookLabel}</span>
                <span>
                  {total} {total === 1 ? p.postOne : p.postMany}
                </span>
                {since ? (
                  <span>
                    {p.sincePrefix} {since}
                  </span>
                ) : null}
              </span>
            </p>
            <div className={styles.bio}>
              <p className="lead">{profile.bio}</p>
            </div>
          </div>
        </div>

        <div className={styles.fbar}>
          {options.length > 2 ? <FilterBar label={p.filterLabel} options={options} param="type" target={`#${feed}`} empty={`#${empty}`} /> : null}
        </div>

        <ul id={feed} className={styles.feed}>
          {posts.map((post) => (
            <li key={post.id} data-filter={post.type}>
              <LogCard post={post} />
            </li>
          ))}
        </ul>
        <Masonry target={`#${feed}`} />
        <p id={empty} className={styles.empty} hidden={posts.length > 0}>
          {p.empty}
        </p>
      </div>
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = { "log.feed": Feed };
