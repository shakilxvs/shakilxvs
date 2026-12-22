import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

const PAGES = ["insights"] as const;

export type InsightsHeroProps = { title: string; lines: string[]; lead: string; latestLabel: string; readSuffix: string };

export const insightsHero = defineSection<InsightsHeroProps>({
  type: "insights.hero",
  label: "Hero and latest article",
  description: "Headline, intro and a card for the newest article.",
  pages: PAGES,
  fields: [
    { key: "title", label: "Headline (full, for screen readers and search)", kind: "text", max: 120 },
    { key: "lines", label: "Headline lines", kind: "lines", max: 5, hint: "How the headline breaks on screen. One line per row." },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    { key: "latestLabel", label: "“Latest” tag", kind: "text", max: 30 },
    { key: "readSuffix", label: "Reading time suffix", kind: "text", max: 30, hint: "Shown after the minutes, e.g. “min read”." },
  ],
  defaults: {
    title: "Plain notes on building software.",
    lines: ["Plain notes on", "building software."],
    lead: "What we learn on real projects, written down.",
    latestLabel: "Latest",
    readSuffix: "min read",
  },
});

export type InsightsListProps = { title: string; filterLabel: string; allLabel: string; empty: string };

export const insightsList = defineSection<InsightsListProps>({
  type: "insights.list",
  label: "All articles",
  description: "Every published article with a topic filter (edit articles under Insights).",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    { key: "filterLabel", label: "Filter label (screen readers)", kind: "text", max: 80 },
    { key: "allLabel", label: "“All” filter label", kind: "text", max: 30 },
    { key: "empty", label: "Empty filter message", kind: "text", max: 160 },
  ],
  defaults: {
    title: "All articles",
    filterLabel: "Filter articles by topic",
    allLabel: "All",
    empty: "No articles on this topic yet.",
  },
});

export const defs: SectionDef[] = [insightsHero, insightsList] as unknown as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "insights",
    path: "/insights",
    title: "Insights",
    seo: { title: "Insights", description: "Plain notes on building software, commerce and growth. What we learn on real projects, written down." },
    sections: [{ type: "insights.hero" }, { type: "insights.list" }, { type: "cta" }],
  },
];
