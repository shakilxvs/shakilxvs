import type { LinkValue } from "../fields";
import { stackOf } from "@/modules/tech/fields";
import { heroArtFields, type HeroArtProps } from "./hero-art.defs";
import { DEFAULT_DRAWINGS, drawingsField, headFields, type HeadProps, type HomeProcessProps } from "./home.defs";
import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

const PAGES = ["services"] as const;

export type ServicesHeroProps = { lines: string[]; lead: string; primary: LinkValue; secondary: LinkValue; gridLabel: string } & HeroArtProps;

export const servicesHero = defineSection<ServicesHeroProps>({
  type: "services.hero",
  label: "Hero and practices",
  description: "Headline, intro, two buttons, the drawing and the practice cards (edit practices under Services).",
  pages: PAGES,
  fields: [
    { key: "lines", label: "Headline lines", kind: "lines", max: 5, hint: "One line per row." },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    { key: "primary", label: "Main button", kind: "link" },
    { key: "secondary", label: "Second button", kind: "link" },
    ...heroArtFields(),
    { key: "gridLabel", label: "Card list label (screen readers)", kind: "text", max: 80 },
  ],
  defaults: {
    lines: ["Build it.", "Launch it.", "Grow it."],
    lead: "Six practices under one roof. Use one, or combine a few.",
    primary: { label: "Start a project", href: "/contact" },
    secondary: { label: "See our work", href: "/work" },
    art: "build",
    artStack: stackOf("typescript", "nextdotjs", "vercel", "googleanalytics"),
    gridLabel: "Practices",
  },
});

export const MODEL_ICONS = [
  { value: "check", label: "Checked box" },
  { value: "cycle", label: "Repeat arrow" },
  { value: "chat", label: "Speech bubble" },
] as const;

export type ServicesModelsProps = HeadProps & {
  items: { title: string; text: string; icon: string }[];
  showAdvisory: boolean;
};

export const servicesModels = defineSection<ServicesModelsProps>({
  type: "services.models",
  label: "Ways to work with us",
  description: "Engagement models. The advisory card comes from Services settings.",
  pages: PAGES,
  fields: [
    ...headFields,
    {
      key: "items",
      label: "Models",
      kind: "list",
      max: 6,
      itemLabel: "Model",
      fields: [
        { key: "title", label: "Title", kind: "text", max: 60 },
        { key: "text", label: "Text", kind: "textarea", max: 200, rows: 2 },
        { key: "icon", label: "Icon", kind: "select", options: MODEL_ICONS },
      ],
    },
    { key: "showAdvisory", label: "Add the advisory card (from Services) at the end", kind: "bool" },
  ],
  defaults: {
    title: "Three ways to work with us",
    lead: "Pick the shape that fits the work.",
    action: { label: "", href: "" },
    items: [
      { title: "Project", text: "A fixed scope and a fixed quote.", icon: "check" },
      { title: "Retainer", text: "A monthly team for ongoing work.", icon: "cycle" },
    ],
    showAdvisory: true,
  },
});

export const servicesProcess = defineSection<HomeProcessProps>({
  type: "services.process",
  label: "How we work",
  description: "The process steps, each with a small drawing (edit the steps themselves under Services).",
  pages: PAGES,
  fields: [...headFields, drawingsField],
  defaults: { title: "How we work", lead: "The same four steps, whatever the size.", action: { label: "", href: "" }, drawings: DEFAULT_DRAWINGS },
});

export const defs: SectionDef[] = [servicesHero, servicesModels, servicesProcess] as unknown as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "services",
    path: "/services",
    title: "Services",
    seo: {
      title: "Services",
      description:
        "Six practices under one roof: product engineering, commerce, websites, AI and automation, growth marketing and creative. Use one, or combine a few.",
    },
    sections: [
      { type: "services.hero" },
      { type: "services.models" },
      { type: "services.process" },
      { type: "cta", props: { title: "Not sure where to start?", lead: "Tell us the problem. We'll suggest the right practice." } },
    ],
  },
];
