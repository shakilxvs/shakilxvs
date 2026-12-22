import type { LinkValue } from "../fields";
import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

const PAGES = ["team"] as const;

export type TeamHeroProps = { lines: string[]; lead: string; primary: LinkValue; secondary: LinkValue };

export const teamHero = defineSection<TeamHeroProps>({
  type: "team.hero",
  label: "Hero",
  description: "Big headline, intro and two buttons.",
  pages: PAGES,
  fields: [
    { key: "lines", label: "Headline lines", kind: "lines", max: 5, hint: "One line per row. Each line slides in on load." },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    { key: "primary", label: "Main button", kind: "link" },
    { key: "secondary", label: "Second button", kind: "link" },
  ],
  defaults: {
    lines: ["The people", "behind the work."],
    lead: "Led by Shakil Ahmed in Dhaka. Working with clients worldwide.",
    primary: { label: "Meet Shakil", href: "/team/shakil" },
    secondary: { label: "Open roles", href: "/careers" },
  },
});

export type TeamDirectoryProps = {
  title: string;
  lead: string;
  filterLabel: string;
  allLabel: string;
  founderTag: string;
  viewProfile: string;
  portraitLabel: string;
  memberPhotoLabel: string;
};

export const teamDirectory = defineSection<TeamDirectoryProps>({
  type: "team.directory",
  label: "Team directory",
  description: "The founder card and member list (edit people under Team).",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    { key: "lead", label: "Intro line", kind: "textarea", max: 300, rows: 2 },
    { key: "filterLabel", label: "Filter label (screen readers)", kind: "text", max: 80 },
    { key: "allLabel", label: "“All” filter label", kind: "text", max: 40 },
    { key: "founderTag", label: "Founder tag", kind: "text", max: 40 },
    { key: "viewProfile", label: "Profile link text", kind: "text", max: 60 },
    { key: "portraitLabel", label: "Missing portrait label", kind: "text", max: 80, hint: "{first} is replaced with the founder's first name." },
    { key: "memberPhotoLabel", label: "Missing member photo label", kind: "text", max: 80 },
  ],
  defaults: {
    title: "Team",
    lead: "Member profiles appear once each person publishes theirs.",
    filterLabel: "Filter by discipline",
    allLabel: "All",
    founderTag: "Founder",
    viewProfile: "View profile",
    portraitLabel: "Portrait of {first}",
    memberPhotoLabel: "Photo slot",
  },
});

export type TeamJoinProps = { title: string; lead: string; primary: LinkValue; showEmail: boolean };

export const teamJoin = defineSection<TeamJoinProps>({
  type: "team.join",
  label: "Join the team",
  description: "The dark closing panel pointing to careers.",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 80 },
    { key: "lead", label: "Line under it", kind: "textarea", max: 200, rows: 2 },
    { key: "primary", label: "Button", kind: "link" },
    { key: "showEmail", label: "Show the studio email as a second button", kind: "bool" },
  ],
  defaults: {
    title: "Want to join?",
    lead: "See open roles and how we hire.",
    primary: { label: "See careers", href: "/careers" },
    showEmail: true,
  },
});

export const defs: SectionDef[] = [teamHero, teamDirectory, teamJoin] as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "team",
    path: "/team",
    title: "Team",
    seo: { title: "Team", description: "The people behind shakilxvs. Led by Shakil Ahmed in Dhaka, working with clients worldwide." },
    sections: [{ type: "team.hero" }, { type: "team.directory" }, { type: "team.join" }],
  },
];
