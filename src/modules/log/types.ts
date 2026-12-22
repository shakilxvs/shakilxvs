export const LOG_TYPES = ["photo", "video", "text", "audio"] as const;
export type LogType = (typeof LOG_TYPES)[number];

/** How a post's type reads on cards and the post page. */
export const LOG_KIND_LABELS: Record<LogType, string> = { photo: "Photo", video: "Video", text: "Note", audio: "Voice memo" };

export type LogMedia = {
  /** Cloudinary path after `/image/upload/` (photos, video posters). */
  path: string;
  width: number;
  height: number;
  alt: string;
};

export type LogPost = {
  /** Stable id (legacy Firestore document id for ported posts). */
  id: string;
  type: LogType;
  title: string;
  /** Body text: the caption for media posts, the note itself for text posts. */
  caption: string;
  /** ISO timestamp. */
  postedAt: string;
  place?: string;
  /** Photo, or the poster frame of a video. */
  media?: LogMedia;
  /** Video or audio file (Cloudinary `video/upload` URL). */
  src?: string;
  /** Playback length, e.g. "0:42". */
  duration?: string;
  tags: string[];
  featured?: boolean;
  /** Sample post: flagged in the admin only, shown while sample content is on. */
  sample?: boolean;
};

export type LogProfile = {
  name: string;
  handle: string;
  bio: string;
  bioIsDraft: boolean;
  avatar: LogMedia;
};
