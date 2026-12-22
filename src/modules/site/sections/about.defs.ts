import { SAMPLE_PHOTOS, sampleImage } from "@/modules/media/samples";
import type { Field, ImageValue, LinkValue } from "../fields";
import { headFields, type HeadProps } from "./home.defs";
import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

const PAGES = ["about"] as const;

export type AboutHeroProps = { lines: string[]; lead: string; primary: LinkValue; secondary: LinkValue; photo: ImageValue; photoLabel: string };

export const aboutHero = defineSection<AboutHeroProps>({
  type: "about.hero",
  label: "Hero",
  description: "Big headline, intro, two buttons and the studio photo slot.",
  pages: PAGES,
  fields: [
    { key: "lines", label: "Headline lines", kind: "lines", max: 5, hint: "One line per row. Each line slides in on load." },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    { key: "primary", label: "Main button", kind: "link" },
    { key: "secondary", label: "Second button", kind: "link" },
    { key: "photo", label: "Studio photo (wide, 21:9)", kind: "image", hint: "Starts as a sample photo. Replace it with your own, or clear it to show the labelled slot." },
    { key: "photoLabel", label: "Photo slot label", kind: "text", max: 80, hint: "Shown only when there is no photo." },
  ],
  defaults: {
    lines: ["A small studio", "for serious", "software."],
    lead: "Based in Dhaka. One team from strategy to code.",
    primary: { label: "Start a project", href: "/contact" },
    secondary: { label: "Meet the team", href: "/team" },
    photo: sampleImage(SAMPLE_PHOTOS.studio),
    photoLabel: "Studio photo, 21:9",
  },
});

const itemFields: Field[] = [
  { key: "title", label: "Title", kind: "text", max: 80 },
  { key: "text", label: "Text", kind: "textarea", max: 300, rows: 2 },
];

export type AboutStoryProps = { title: string; lead: string; yearLabel: string; items: { title: string; text: string }[] };

export const aboutStory = defineSection<AboutStoryProps>({
  type: "about.story",
  label: "How it started",
  description: "Timeline of draft story beats. Not shown on the site (its years are still to fill in).",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    { key: "lead", label: "Intro line", kind: "textarea", max: 300, rows: 2 },
    { key: "yearLabel", label: "Year label", kind: "text", max: 20 },
    { key: "items", label: "Story beats", kind: "list", max: 8, itemLabel: "Beat", fields: itemFields },
  ],
  defaults: {
    title: "How it started",
    lead: "From freelance builds to a studio, one client at a time.",
    yearLabel: "[Year]",
    items: [
      { title: "First client builds", text: "Software for small businesses, built one at a time." },
      { title: "shakilxvs takes shape", text: "Design, code and growth under one name." },
      { title: "Six practices, one team", text: "From first idea to launch and after." },
    ],
  },
});

export type AboutPrinciplesProps = { title: string; lead: string; items: { title: string; text: string; pastel: number }[] };

export const aboutPrinciples = defineSection<AboutPrinciplesProps>({
  type: "about.principles",
  label: "Principles",
  description: "Coloured cards with the studio's rules.",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    { key: "lead", label: "Intro line", kind: "textarea", max: 300, rows: 2 },
    {
      key: "items",
      label: "Principles",
      kind: "list",
      max: 9,
      itemLabel: "Principle",
      fields: [...itemFields, { key: "pastel", label: "Colour (1–6)", kind: "number", min: 1, max: 6 }],
    },
  ],
  defaults: {
    title: "What we hold to",
    lead: "Five rules for every project.",
    items: [
      { title: "Outcomes over platforms", text: "We pick tools for the result, not the trend.", pastel: 1 },
      { title: "Working software early", text: "You see something real early, not a slide deck.", pastel: 2 },
      { title: "Write it down", text: "Decisions and handover notes in plain words.", pastel: 3 },
      { title: "You own everything", text: "Code, accounts and designs sit in your name.", pastel: 4 },
      { title: "Say when we're not the fit", text: "And point you to someone who is.", pastel: 6 },
    ],
  },
});

export const aboutPractices = defineSection<HeadProps>({
  type: "about.practices",
  label: "Practices",
  description: "The service cards (edit the services themselves under Services).",
  pages: PAGES,
  fields: headFields,
  defaults: { title: "Six practices. One team.", lead: "Use one, or combine a few.", action: { label: "All services", href: "/services" } },
});

export type AboutFounderProps = { quote: string; profileLabel: string; secondary: LinkValue; showDraftTag: boolean };

export const aboutFounder = defineSection<AboutFounderProps>({
  type: "about.founder",
  label: "Founder note",
  description: "Founder photo, a quote and links (name and photo come from Team).",
  pages: PAGES,
  fields: [
    { key: "quote", label: "Quote", kind: "textarea", max: 300, rows: 3 },
    { key: "profileLabel", label: "Profile button", kind: "text", max: 80, hint: "{first} is replaced with the founder's first name." },
    { key: "secondary", label: "Second button", kind: "link" },
    { key: "showDraftTag", label: "Show the “draft” tag (only while sample content is on)", kind: "bool" },
  ],
  defaults: {
    quote: "We build what small teams use every day, and we stay after launch.",
    profileLabel: "Read {first}'s profile",
    secondary: { label: "Meet the team", href: "/team" },
    showDraftTag: true,
  },
});

export const aboutTeam = defineSection<HeadProps>({
  type: "about.team",
  label: "Team",
  description: "The team members from Team (founder shown separately), with a link to the full page.",
  pages: PAGES,
  fields: headFields,
  defaults: { title: "The team", lead: "The people who build and run your project.", action: { label: "Meet the team", href: "/team" } },
});

export type AboutRemoteProps = { title: string; lead: string; action: LinkValue; photo: ImageValue; photoLabel: string; showDraftTag: boolean };

export const aboutRemote = defineSection<AboutRemoteProps>({
  type: "about.remote",
  label: "Remote-first",
  description: "Where the studio works, with a team photo slot.",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    { key: "lead", label: "Text", kind: "textarea", max: 300, rows: 2 },
    { key: "action", label: "Button", kind: "link" },
    { key: "photo", label: "Team photo (3:2)", kind: "image", hint: "Starts as a sample photo. Replace it with your own, or clear it to show the labelled slot." },
    { key: "photoLabel", label: "Photo slot label", kind: "text", max: 80, hint: "Shown only when there is no photo." },
    { key: "showDraftTag", label: "Show the “draft” tag (only while sample content is on)", kind: "bool" },
  ],
  defaults: {
    title: "Remote-first, based in Dhaka",
    lead: "UTC+6. We agree overlap hours with every client at kickoff.",
    action: { label: "See open roles", href: "/careers" },
    photo: sampleImage(SAMPLE_PHOTOS.remote),
    photoLabel: "Team photo, 3:2",
    showDraftTag: true,
  },
});

export const defs: SectionDef[] = [aboutHero, aboutStory, aboutPrinciples, aboutPractices, aboutFounder, aboutTeam, aboutRemote] as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "about",
    path: "/about",
    title: "About",
    seo: {
      title: "About",
      description:
        "shakilxvs is a product and technology studio based in Dhaka, Bangladesh, founded by Shakil Ahmed. One team from strategy to code.",
    },
    sections: [
      { type: "about.hero" },
      { type: "about.story" },
      { type: "about.principles" },
      { type: "about.practices" },
      { type: "about.founder" },
      { type: "about.team" },
      { type: "logos" },
      { type: "about.remote" },
      { type: "cta", props: { title: "Let's build something useful." } },
    ],
  },
];
