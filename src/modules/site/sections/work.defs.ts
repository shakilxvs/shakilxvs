import type { LinkValue } from "../fields";
import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

export type WorkGridProps = {
  lines: string[];
  lead: string;
  primary: LinkValue;
  filterLabel: string;
  allLabel: string;
  empty: string;
};

export const workGrid = defineSection<WorkGridProps>({
  type: "work.grid",
  label: "Hero and projects",
  description: "Headline, intro, practice filter and every published project (edit projects under Work).",
  pages: ["work"],
  fields: [
    { key: "lines", label: "Headline lines", kind: "lines", max: 5, hint: "One line per row." },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    { key: "primary", label: "Button when a filter is empty", kind: "link", hint: "Shown with the empty message, so a visitor always has a next step." },
    { key: "filterLabel", label: "Filter label (screen readers)", kind: "text", max: 80 },
    { key: "allLabel", label: "“All” filter label", kind: "text", max: 30 },
    { key: "empty", label: "Empty filter message", kind: "text", max: 160 },
  ],
  defaults: {
    lines: ["Selected", "work"],
    lead: "Client launches and studio builds.",
    primary: { label: "Start a project", href: "/contact" },
    filterLabel: "Filter projects by practice",
    allLabel: "All",
    empty: "No projects in this practice yet.",
  },
});

export const defs: SectionDef[] = [workGrid] as unknown as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "work",
    path: "/work",
    title: "Work",
    seo: { title: "Work", description: "Selected work: client launches and studio builds, from websites and Shopify stores to custom software." },
    sections: [{ type: "work.grid" }, { type: "testimonials" }, { type: "logos" }, { type: "cta", props: { title: "Your project could be next." } }],
  },
];
