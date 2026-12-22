import { CldImage } from "@/components/ui/cld-image";
import { FilterBar } from "@/components/ui/filter-bar";
import { pastel } from "@/components/ui/pastel";
import { cropStep } from "@/lib/image-frame";
import { LOG_TYPES, countLogPosts, getLogProfile, listLogPosts, type LogType } from "@/modules/log";
import { LogCard } from "@/app/(site)/log/_components/log-card";
import styles from "@/app/(site)/log/log.module.css";
import type { LogFeedProps } from "./log.defs";
import type { SectionComponent } from "./types";

const Feed: SectionComponent<LogFeedProps> = async ({ props: p, ctx }) => {
  const [profile, posts, counts] = await Promise.all([getLogProfile(), listLogPosts(), countLogPosts()]);
  const labels: Record<LogType, string> = { photo: p.photoLabel, video: p.videoLabel, text: p.textLabel, audio: p.audioLabel };
  const options = [
    { value: "all", label: p.allLabel, count: counts.all },
    // Only types that have posts, so the filter never offers an empty view.
    ...LOG_TYPES.filter((t) => counts[t] > 0).map((t) => ({ value: t, label: labels[t], count: counts[t] })),
  ];
  const feed = ctx.id("log-feed");
  const empty = ctx.id("log-empty");

  return (
    <section aria-labelledby={ctx.id("lg-h")} style={{ padding: "32px 0 clamp(88px, 10vw, 140px)" }}>
      <div className="w">
        {p.cover ? (
          <div className={styles.cov} style={{ overflow: "hidden", padding: 0 }}>
            <CldImage
              path={p.cover.path}
              crop={cropStep(p.cover, 4)}
              alt={p.cover.alt}
              width={1600}
              height={400}
              sizes="(max-width: 1240px) 94vw, 1200px"
              priority
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
        ) : (
          <div className={`pastel ${styles.cov}`} style={pastel(1)} aria-hidden="true" />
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
              <span>{p.bookLabel}</span>
              <span>
                {profile.postCount} {profile.postCount === 1 ? p.postOne : p.postMany}
              </span>
              {profile.since ? (
                <span>
                  {p.sincePrefix} {profile.since}
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div className={styles.bio}>
          <p className="lead">{profile.bio}</p>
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
        <p id={empty} className={styles.empty} hidden={posts.length > 0}>
          {p.empty}
        </p>
      </div>
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = { "log.feed": Feed };
