import type { LinkValue } from "../fields";
import { stackField, stackOf, type StackValue } from "@/modules/tech/fields";
import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

const PAGES = ["careers"] as const;

export type CareersHeroProps = {
  lines: string[];
  lead: string;
  primary: LinkValue;
  secondary: LinkValue;
  hubLabel: string;
  hubTitle: string;
  hubTag: string;
  hubWelcome: string;
  hubSubtitle: string;
  doneLabel: string;
  todayLabel: string;
  checklist: { text: string; status: string }[];
};

export const careersHero = defineSection<CareersHeroProps>({
  type: "careers.hero",
  label: "Hero",
  description: "Headline, intro, two buttons and the team hub sample card.",
  pages: PAGES,
  fields: [
    { key: "lines", label: "Headline lines", kind: "lines", max: 5, hint: "One line per row. Each line slides in on load." },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    { key: "primary", label: "Main button", kind: "link" },
    { key: "secondary", label: "Second button", kind: "link" },
    { key: "hubLabel", label: "Sample card description (screen readers)", kind: "text", max: 160 },
    { key: "hubTitle", label: "Sample card title", kind: "text", max: 40 },
    { key: "hubTag", label: "Sample card tag", kind: "text", max: 30 },
    { key: "hubWelcome", label: "Sample card greeting", kind: "text", max: 60 },
    { key: "hubSubtitle", label: "Sample card subtitle", kind: "text", max: 60 },
    { key: "doneLabel", label: "“Done” pill", kind: "text", max: 20 },
    { key: "todayLabel", label: "“Today” pill", kind: "text", max: 20 },
    {
      key: "checklist",
      label: "Sample checklist",
      kind: "list",
      max: 6,
      itemLabel: "Item",
      fields: [
        { key: "text", label: "Item", kind: "text", max: 60 },
        {
          key: "status",
          label: "State",
          kind: "select",
          options: [
            { value: "done", label: "Done" },
            { value: "today", label: "Today" },
            { value: "todo", label: "To do" },
          ],
        },
      ],
    },
  ],
  defaults: {
    lines: ["Build real", "products", "with us."],
    lead: "Remote roles, led from Dhaka.",
    primary: { label: "See open roles", href: "#roles" },
    secondary: { label: "General application", href: "#apply" },
    hubLabel: "Sample preview of the team hub: a first-week checklist",
    hubTitle: "Team hub",
    hubTag: "Sample",
    hubWelcome: "Welcome back",
    hubSubtitle: "Your first week",
    doneLabel: "Done",
    todayLabel: "Today",
    checklist: [
      { text: "Sign your contract", status: "done" },
      { text: "Set up your accounts", status: "done" },
      { text: "Meet the team", status: "today" },
      { text: "Ship a first task", status: "todo" },
    ],
  },
});

export const CAREER_ICONS = [
  { value: "screen", label: "Screen" },
  { value: "doc", label: "Document" },
  { value: "globe", label: "Globe" },
  { value: "money", label: "Money" },
] as const;

export type CareersWorkProps = {
  title: string;
  lead: string;
  showDraftTag: boolean;
  cards: { icon: string; title: string; text: string; sampleNote: string; sampleOnly: boolean }[];
  toolsTitle: string;
  tools: StackValue;
};

export const careersWork = defineSection<CareersWorkProps>({
  type: "careers.work",
  label: "How we work",
  description: "Cards about working at the studio.",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    { key: "lead", label: "Intro line", kind: "textarea", max: 300, rows: 2 },
    { key: "showDraftTag", label: "Show the “draft” tag (only while sample content is on)", kind: "bool" },
    {
      key: "cards",
      label: "Cards",
      kind: "list",
      max: 8,
      itemLabel: "Card",
      fields: [
        { key: "icon", label: "Icon", kind: "select", options: CAREER_ICONS },
        { key: "title", label: "Title", kind: "text", max: 60 },
        { key: "text", label: "Text", kind: "textarea", max: 300, rows: 2 },
        { key: "sampleNote", label: "Extra text while sample content is on", kind: "text", max: 120 },
        { key: "sampleOnly", label: "Show only while sample content is on", kind: "bool" },
      ],
    },
    { key: "toolsTitle", label: "Tools heading", kind: "text", max: 80, hint: "Shown above the tools. Leave the tools empty to hide both." },
    stackField("tools", "Tools you'll use", { max: 16 }),
  ],
  defaults: {
    title: "How we work",
    lead: "Small teams, clear goals, real clients.",
    showDraftTag: true,
    cards: [
      { icon: "screen", title: "Real products", text: "Software clients run their business on.", sampleNote: "", sampleOnly: false },
      { icon: "doc", title: "Written first", text: "Plans and decisions live in writing.", sampleNote: "", sampleOnly: false },
      { icon: "globe", title: "Remote", text: "Work from where you are.", sampleNote: " [Overlap hours] with Dhaka.", sampleOnly: false },
      { icon: "money", title: "Pay and benefits", text: "[Pay band] and [Benefits], set per role.", sampleNote: "", sampleOnly: true },
    ],
    toolsTitle: "Tools you'll use",
    tools: stackOf("github", "slack", "notion", "figma", "linear", "typescript", "nextdotjs", "postgresql", "vercel", "claude"),
  },
});

export type CareersRolesProps = {
  title: string;
  leadSample: string;
  leadOpen: string;
  leadNone: string;
  filterLabel: string;
  allLabel: string;
  sampleTag: string;
  emptyFiltered: string;
  emptyNone: string;
  emptyAction: LinkValue;
};

export const careersRoles = defineSection<CareersRolesProps>({
  type: "careers.roles",
  label: "Open roles",
  description: "The job list with its filter (edit roles under Careers).",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    { key: "leadSample", label: "Intro while only sample roles show", kind: "text", max: 200 },
    { key: "leadOpen", label: "Intro when roles are open", kind: "text", max: 200 },
    { key: "leadNone", label: "Intro when no role is open", kind: "text", max: 200 },
    { key: "filterLabel", label: "Filter label (screen readers)", kind: "text", max: 80 },
    { key: "allLabel", label: "“All” filter label", kind: "text", max: 40 },
    { key: "sampleTag", label: "Sample role tag", kind: "text", max: 30 },
    { key: "emptyFiltered", label: "Empty message (filtered team)", kind: "text", max: 120 },
    { key: "emptyNone", label: "Empty message (no roles)", kind: "text", max: 120 },
    { key: "emptyAction", label: "Empty-state button", kind: "link" },
  ],
  defaults: {
    title: "Open roles",
    leadSample: "Sample listings until hiring opens.",
    leadOpen: "Roles we are hiring for now.",
    leadNone: "None open right now. A general application still reaches us.",
    filterLabel: "Filter by department",
    allLabel: "All",
    sampleTag: "Sample",
    emptyFiltered: "No roles in this team right now.",
    emptyNone: "No open roles right now.",
    emptyAction: { label: "Send a general application", href: "#apply" },
  },
});

export type CareersHireProps = { title: string; lead: string; steps: { title: string; text: string }[] };

export const careersHire = defineSection<CareersHireProps>({
  type: "careers.hire",
  label: "How we hire",
  description: "Numbered hiring steps.",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    { key: "lead", label: "Intro line", kind: "textarea", max: 300, rows: 2 },
    {
      key: "steps",
      label: "Steps",
      kind: "list",
      max: 8,
      itemLabel: "Step",
      fields: [
        { key: "title", label: "Title", kind: "text", max: 60 },
        { key: "text", label: "Text", kind: "textarea", max: 300, rows: 2 },
      ],
    },
  ],
  defaults: {
    title: "How we hire",
    lead: "Four steps. You hear back at each one.",
    steps: [
      { title: "Apply", text: "A short form and your CV." },
      { title: "Screening", text: "We read every application." },
      { title: "Interview", text: "A conversation about real work." },
      { title: "Offer", text: "Then onboarding in the team hub." },
    ],
  },
});

export type CareersApplyProps = { title: string; lead: string };

export const careersApply = defineSection<CareersApplyProps>({
  type: "careers.apply",
  label: "General application",
  description: "Heading and intro beside the general application form.",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    { key: "lead", label: "Intro line", kind: "textarea", max: 300, rows: 2 },
  ],
  defaults: { title: "No role fits?", lead: "Send a general application. We keep it for the next opening." },
});

export const defs: SectionDef[] = [careersHero, careersWork, careersRoles, careersHire, careersApply] as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "careers",
    path: "/careers",
    title: "Careers",
    seo: { title: "Careers", description: "Remote roles at shakilxvs, led from Dhaka. See open roles, how we hire, or send a general application." },
    sections: [{ type: "careers.hero" }, { type: "careers.work" }, { type: "careers.roles" }, { type: "careers.hire" }, { type: "careers.apply" }],
  },
];
