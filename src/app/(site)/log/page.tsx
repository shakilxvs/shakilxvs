import { CldImage } from "@/components/ui/cld-image";
import { FilterBar } from "@/components/ui/filter-bar";
import { CameraIcon } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import { DraftTag } from "@/components/ui/placeholders";
import { getShowPlaceholders } from "@/modules/settings";
import { pageMetadata } from "@/lib/seo/metadata";
import { LOG_TYPES, countLogPosts, getLogProfile, listLogPosts, type LogType } from "@/modules/log";
import { LogCard } from "./_components/log-card";
import styles from "./log.module.css";

export const metadata = pageMetadata({
  title: "LogBook",
  description: "Shakil Ahmed's LogBook: photos, clips, notes and voice memos from days off the clock.",
  path: "/log",
  type: "profile",
});

const FILTER_LABELS: Record<LogType, string> = { photo: "Photo", video: "Video", text: "Text", audio: "Audio" };

export default async function LogPage() {
  const showPlaceholders = await getShowPlaceholders();
  const [profile, posts, counts] = await Promise.all([getLogProfile(), listLogPosts(), countLogPosts()]);
  const options = [
    { value: "all", label: "All", count: counts.all },
    // Only types that have posts, so the filter never offers an empty view.
    ...LOG_TYPES.filter((t) => counts[t] > 0).map((t) => ({ value: t, label: FILTER_LABELS[t], count: counts[t] })),
  ];

  return (
    <section aria-labelledby="lg-h" style={{ padding: "32px 0 clamp(88px, 10vw, 140px)" }}>
      <div className="w">
        {showPlaceholders ? (
          <div className={`ph ${styles.cov}`} role="img" aria-label="Placeholder: cover photo, about 4:1">
            <CameraIcon size={36} />
            <span>Cover photo, about 4:1</span>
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
            <h1 id="lg-h" className={`h1 ${styles.name}`}>
              {profile.name}
            </h1>
            <p className={styles.handle}>
              <strong>{profile.handle}</strong>
              <span>LogBook</span>
              <span>
                {profile.postCount} {profile.postCount === 1 ? "post" : "posts"}
              </span>
              {profile.since ? <span>Since {profile.since}</span> : null}
            </p>
          </div>
        </div>

        <div className={styles.bio}>
          <p className="lead">{profile.bio}</p>
          {profile.bioIsDraft ? <DraftTag /> : null}
        </div>

        <div className={styles.fbar}>
          {options.length > 2 ? <FilterBar label="Filter posts by type" options={options} param="type" target="#log-feed" empty="#log-empty" /> : null}
        </div>

        <ul id="log-feed" className={styles.feed}>
          {posts.map((post) => (
            <li key={post.id} data-filter={post.type}>
              <LogCard post={post} />
            </li>
          ))}
        </ul>
        <p id="log-empty" className={styles.empty} hidden>
          No posts of this type yet.
        </p>
      </div>
    </section>
  );
}
