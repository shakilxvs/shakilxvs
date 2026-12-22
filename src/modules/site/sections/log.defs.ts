import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

export type LogFeedProps = {
  coverPlaceholder: string;
  bookLabel: string;
  postOne: string;
  postMany: string;
  sincePrefix: string;
  filterLabel: string;
  allLabel: string;
  photoLabel: string;
  videoLabel: string;
  textLabel: string;
  audioLabel: string;
  empty: string;
};

export const logFeed = defineSection<LogFeedProps>({
  type: "log.feed",
  label: "Profile and feed",
  description: "Cover, profile, bio and every LogBook post with a type filter (edit posts and the bio under LogBook).",
  pages: ["log"],
  fields: [
    { key: "coverPlaceholder", label: "Cover placeholder label (sample content only)", kind: "text", max: 80 },
    { key: "bookLabel", label: "Name of the LogBook", kind: "text", max: 40 },
    { key: "postOne", label: "Word for one post", kind: "text", max: 20 },
    { key: "postMany", label: "Word for several posts", kind: "text", max: 20 },
    { key: "sincePrefix", label: "Before the start year", kind: "text", max: 20, hint: "e.g. “Since” → “Since 2019”." },
    { key: "filterLabel", label: "Filter label (screen readers)", kind: "text", max: 80 },
    { key: "allLabel", label: "“All” filter label", kind: "text", max: 30 },
    { key: "photoLabel", label: "Photo filter label", kind: "text", max: 30 },
    { key: "videoLabel", label: "Video filter label", kind: "text", max: 30 },
    { key: "textLabel", label: "Text filter label", kind: "text", max: 30 },
    { key: "audioLabel", label: "Audio filter label", kind: "text", max: 30 },
    { key: "empty", label: "Empty filter message", kind: "text", max: 160 },
  ],
  defaults: {
    coverPlaceholder: "Cover photo, about 4:1",
    bookLabel: "LogBook",
    postOne: "post",
    postMany: "posts",
    sincePrefix: "Since",
    filterLabel: "Filter posts by type",
    allLabel: "All",
    photoLabel: "Photo",
    videoLabel: "Video",
    textLabel: "Text",
    audioLabel: "Audio",
    empty: "No posts of this type yet.",
  },
});

export const defs: SectionDef[] = [logFeed] as unknown as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "log",
    path: "/log",
    title: "LogBook",
    seo: { title: "LogBook", description: "Shakil Ahmed's LogBook: photos, clips, notes and voice memos from days off the clock." },
    sections: [{ type: "log.feed" }],
  },
];
