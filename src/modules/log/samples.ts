import type { LogPost } from "./types";

/**
 * Labelled samples for the post types the legacy LogBook never had (video, voice memo, note).
 * Shown only while `showPlaceholders` is on, so every filter has something to show in review.
 */
export const SAMPLE_POSTS: LogPost[] = [
  {
    id: "sample-note-1",
    type: "text",
    title: "Slow mornings, better code.",
    caption: "Slow mornings, better code. Same rule every week.",
    postedAt: "2026-12-11T06:00:00.000Z",
    tags: ["note"],
    sample: true,
  },
  {
    id: "sample-audio-1",
    type: "audio",
    title: "Rain on the tin roof",
    caption: "A voice memo slot. Audio posts play here once uploaded.",
    postedAt: "2026-12-09T06:00:00.000Z",
    duration: "0:42",
    tags: ["voice memo"],
    sample: true,
  },
  {
    id: "sample-video-1",
    type: "video",
    title: "Ferry ride, early fog",
    caption: "A video slot. Clips play here once uploaded.",
    postedAt: "2026-12-07T06:00:00.000Z",
    duration: "1:08",
    tags: ["video"],
    sample: true,
  },
];
