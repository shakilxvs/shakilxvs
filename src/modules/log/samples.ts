import type { LogPost } from "./types";

/**
 * Sample posts for the types the legacy LogBook never had (video, voice memo, note), so every
 * filter has something to show. Flagged `sample` for the admin only (Sample badge, Replace,
 * "Remove all samples"); public pages show them like any post while sample content is on.
 */
export const SAMPLE_POSTS: LogPost[] = [
  {
    id: "slow-mornings",
    type: "text",
    title: "Slow mornings, better code.",
    caption: "Slow mornings, better code. Same rule every week.",
    postedAt: "2026-12-11T06:00:00.000Z",
    tags: ["note"],
    sample: true,
  },
  {
    id: "rain-on-the-tin-roof",
    type: "audio",
    title: "Rain on the tin roof",
    caption: "Rain on the tin roof, a short voice memo.",
    postedAt: "2026-12-09T06:00:00.000Z",
    duration: "0:42",
    tags: ["voice memo"],
    sample: true,
  },
  {
    id: "ferry-ride-early-fog",
    type: "video",
    title: "Ferry ride, early fog",
    caption: "Ferry ride in the early fog, a short clip.",
    postedAt: "2026-12-07T06:00:00.000Z",
    duration: "1:08",
    tags: ["video"],
    sample: true,
  },
];
