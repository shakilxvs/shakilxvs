import { LAYER_KINDS, type LayerKind } from "@/components/tech/layer-kinds";
import { STATION_KINDS, type StationKind } from "@/components/tech/station-kinds";
import { stackField, stackOf, type StackValue } from "@/modules/tech/fields";
import type { Field, ImageValue, LinkValue } from "../fields";
import { defineSection, type SystemPageSeed } from "./types";

const PAGES = ["home"] as const;

/** Heading + lead + optional button, shared by most home sections. */
export const headFields: Field[] = [
  { key: "title", label: "Heading", kind: "text", max: 120 },
  { key: "lead", label: "Intro line", kind: "textarea", max: 300, rows: 2 },
  { key: "action", label: "Button", kind: "link", hint: "Leave the label empty to hide the button." },
];

export type HeadProps = { title: string; lead: string; action: LinkValue };

export const HERO_MOCKS = [
  { value: "ops", label: "Ops console (platforms)" },
  { value: "store", label: "Store bag (commerce)" },
  { value: "support", label: "Support inbox (AI)" },
  { value: "parcel", label: "Parcel app (apps)" },
] as const;

export type HomeHeroProps = {
  lines: string[];
  lead: string;
  primary: LinkValue;
  secondary: LinkValue;
  tabs: { label: string; url: string; pastel: number; mock: string }[];
  layers: { kind: LayerKind; label: string; sub: string; stack: StackValue }[];
  diagramAlt: string;
  /** The packets flowing down the pipes. Off: a still drawing. Reduced motion is always still. */
  animate: boolean;
  speed: HeroSpeed;
};

export const HERO_SPEEDS = [
  { value: "slow", label: "Slow" },
  { value: "normal", label: "Normal" },
  { value: "fast", label: "Fast" },
] as const;
export type HeroSpeed = (typeof HERO_SPEEDS)[number]["value"];
/** How many times faster than the designed pace (2.8 s a trip). */
export const HERO_SPEED_FACTOR: Record<HeroSpeed, number> = { slow: 0.6, normal: 1, fast: 1.7 };

export const homeHero = defineSection<HomeHeroProps>({
  type: "home.hero",
  label: "Hero",
  description: "Big headline, intro, two buttons and the product tabs.",
  pages: PAGES,
  fields: [
    { key: "lines", label: "Headline lines", kind: "lines", max: 5, hint: "One line per row. Each line slides in on load." },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    { key: "primary", label: "Main button", kind: "link" },
    { key: "secondary", label: "Second button", kind: "link" },
    {
      key: "tabs",
      label: "Product tabs",
      kind: "list",
      max: 6,
      itemLabel: "Tab",
      fields: [
        { key: "label", label: "Tab label", kind: "text", max: 40 },
        { key: "url", label: "Bar caption", kind: "text", max: 80, hint: "What the screen shows, e.g. \"Ops console, today\". Not a web address: never an example.com or a made-up domain." },
        { key: "pastel", label: "Colour (1–6)", kind: "number", min: 1, max: 6 },
        { key: "mock", label: "Illustration", kind: "select", options: HERO_MOCKS },
      ],
    },
    {
      key: "layers",
      label: "Stack drawing",
      kind: "list",
      max: 5,
      itemLabel: "Layer",
      hint: "The exploded view beside the headline, top layer first. Leave empty to hide it.",
      fields: [
        { key: "kind", label: "Drawing", kind: "select", options: LAYER_KINDS },
        { key: "label", label: "Label", kind: "text", max: 24 },
        { key: "sub", label: "Detail line", kind: "text", max: 40 },
        stackField("stack", "Logos on this layer", { max: 6 }),
      ],
    },
    { key: "diagramAlt", label: "Drawing description (for screen readers)", kind: "textarea", max: 300, rows: 2 },
    { key: "animate", label: "Animate the drawing", kind: "bool", hint: "Data flows down the pipes. Visitors who ask their device for less motion always see it still." },
    { key: "speed", label: "Animation speed", kind: "select", options: HERO_SPEEDS },
  ],
  defaults: {
    lines: ["We build the", "software your", "business runs on."],
    lead: "A product and technology studio. Strategy, design and code in one team.",
    primary: { label: "Start a project", href: "/contact" },
    secondary: { label: "See our work", href: "/work" },
    tabs: [
      { label: "Platforms", url: "Ops console, today", pastel: 1, mock: "ops" },
      { label: "Commerce", url: "Storefront, your bag", pastel: 2, mock: "store" },
      { label: "AI & automation", url: "Support inbox", pastel: 4, mock: "support" },
      { label: "Apps", url: "Parcel, iOS and Android", pastel: 6, mock: "parcel" },
    ],
    layers: [
      { kind: "channels", label: "Channels", sub: "Social, ads and analytics", stack: stackOf("facebook", "instagram", "tiktok", "whatsapp", "youtube", "googleanalytics") },
      { kind: "apps", label: "Apps", sub: "Web, iOS and Android", stack: stackOf("react", "nextdotjs", "flutter", "swift") },
      { kind: "api", label: "API", sub: "Integrations and payments", stack: stackOf("graphql", "nodedotjs", "typescript", "python", "stripe") },
      { kind: "services", label: "Services", sub: "Servers, queues and the cloud", stack: stackOf("docker", "cloudflare", "vercel") },
      { kind: "data", label: "Data", sub: "Databases and media", stack: stackOf("postgresql", "redis", "cloudinary") },
    ],
    diagramAlt:
      "An exploded view of a product: channels such as Facebook, Instagram and WhatsApp on top, then web and mobile apps, the API, servers in the cloud, and databases at the base, joined by pipes that carry data between them.",
    animate: true,
    speed: "normal",
  },
});

export const homePractices = defineSection<HeadProps>({
  type: "home.practices",
  label: "Practices",
  description: "The service cards (edit the services themselves under Services).",
  pages: PAGES,
  fields: headFields,
  defaults: { title: "Six practices. One team.", lead: "Pick one or combine a few.", action: { label: "All services", href: "/services" } },
});

export type CountedHeadProps = HeadProps & { count: number };

export const homeWork = defineSection<CountedHeadProps>({
  type: "home.work",
  label: "Selected work",
  description: "Featured projects (mark projects as featured under Work).",
  pages: PAGES,
  fields: [...headFields, { key: "count", label: "How many projects", kind: "number", min: 1, max: 9 }],
  defaults: {
    title: "Selected work",
    lead: "Studio builds, one for each of our practices. Client sites and stores are in the full archive.",
    action: { label: "See all work", href: "/work" },
    count: 6,
  },
});

export type StepDrawing = { kind: StationKind; stack: StackValue };
export type HomeProcessProps = HeadProps & { drawings: StepDrawing[] };

/** "Step drawings": one isometric drawing per process step, with the logos on it. */
export const drawingsField: Field = {
  key: "drawings",
  label: "Step drawings",
  kind: "list",
  max: 6,
  itemLabel: "Drawing",
  hint: "One per step, in order. A step without a drawing shows text only.",
  fields: [
    { key: "kind", label: "Drawing", kind: "select", options: STATION_KINDS },
    stackField("stack", "Logos in the drawing", { max: 3 }),
  ],
};

export const DEFAULT_DRAWINGS: StepDrawing[] = [
  { kind: "talk", stack: stackOf("whatsapp") },
  { kind: "scope", stack: stackOf("figma") },
  { kind: "build", stack: stackOf("typescript", "nextdotjs", "postgresql") },
  { kind: "grow", stack: stackOf("googleanalytics", "meta") },
];

export const homeProcess = defineSection<HomeProcessProps>({
  type: "home.process",
  label: "How we work",
  description: "The process steps, each with a small drawing (edit the steps themselves under Services).",
  pages: PAGES,
  fields: [...headFields, drawingsField],
  defaults: {
    title: "How we work",
    lead: "Four steps, for a two-week fix or a year-long build.",
    action: { label: "", href: "" },
    drawings: DEFAULT_DRAWINGS,
  },
});

/** Who the founder note shows: the Team profile, or a photo, name and role set in the section. */
export type FounderOverride = { useProfile: boolean; photo: ImageValue; name: string; role: string };

export const founderFields: Field[] = [
  {
    key: "useProfile",
    label: "Use the Team profile",
    kind: "bool",
    hint: "On: the photo, name and role come from the founder's Team profile. Off: set them below (anything left empty still comes from Team).",
  },
  { key: "photo", label: "Photo", kind: "image", hint: "Portrait, shown at 4:5. Set a focus point on the face." },
  { key: "name", label: "Name", kind: "text", max: 80 },
  { key: "role", label: "Role", kind: "text", max: 120, hint: "Shown under the name, e.g. “Founder, Dhaka”." },
];

export const FOUNDER_DEFAULTS: FounderOverride = { useProfile: true, photo: null, name: "", role: "" };

export type HomeFounderProps = FounderOverride & { quote: string; action: LinkValue };

export const homeFounder = defineSection<HomeFounderProps>({
  type: "home.founder",
  label: "Founder note",
  description: "Founder photo, a short quote and a link.",
  pages: PAGES,
  fields: [
    { key: "quote", label: "Quote", kind: "textarea", max: 300, rows: 3 },
    { key: "action", label: "Button", kind: "link" },
    ...founderFields,
  ],
  defaults: {
    quote: "We build what small teams use every day, and we stay after launch.",
    action: { label: "About the studio", href: "/about" },
    ...FOUNDER_DEFAULTS,
  },
});

export type HomeTeamProps = HeadProps & {
  /** Picked people in order. Empty: everyone on the Team page, in the Team order. */
  members: { person: string }[];
  /** How many to show when nobody is picked. */
  count: number;
  /** Include the founder (when nobody is picked). */
  showFounder: boolean;
};

export const homeTeam = defineSection<HomeTeamProps>({
  type: "home.team",
  label: "Team",
  description: "Introduces the team: pick people and their order, or show everyone on the Team page. With nobody picked, it stays hidden until two or more people are listed.",
  pages: PAGES,
  fields: [
    ...headFields,
    {
      key: "members",
      label: "People",
      kind: "list",
      max: 12,
      itemLabel: "Person",
      hint: "Shown in this order. Leave empty to show everyone on the Team page, in the Team order. Only people listed on the Team page appear.",
      fields: [{ key: "person", label: "Person", kind: "person" }],
    },
    { key: "count", label: "How many (when nobody is picked)", kind: "number", min: 2, max: 12 },
    { key: "showFounder", label: "Include the founder (when nobody is picked)", kind: "bool" },
  ],
  defaults: {
    title: "The team",
    lead: "The people who design, build and look after what we make.",
    action: { label: "Meet the team", href: "/team" },
    members: [],
    count: 6,
    showFounder: true,
  },
});

export const homeLog = defineSection<CountedHeadProps>({
  type: "home.log",
  label: "LogBook strip",
  description: "The latest LogBook posts.",
  pages: PAGES,
  fields: [...headFields, { key: "count", label: "How many posts", kind: "number", min: 1, max: 8 }],
  defaults: {
    title: "Off the clock",
    lead: "Shakil's LogBook: photos, clips, notes and voice memos.",
    action: { label: "Open the LogBook", href: "/log" },
    count: 4,
  },
});

export const homeInsights = defineSection<CountedHeadProps>({
  type: "home.insights",
  label: "Latest insights",
  description: "The latest articles. Hidden while there are none.",
  pages: PAGES,
  fields: [...headFields, { key: "count", label: "How many articles", kind: "number", min: 1, max: 6 }],
  defaults: {
    title: "Insights",
    lead: "Plain notes on building software.",
    action: { label: "Read all insights", href: "/insights" },
    count: 3,
  },
});

export const homeDefs = [homeHero, homePractices, homeWork, homeProcess, homeFounder, homeTeam, homeLog, homeInsights];

export const homePage: SystemPageSeed = {
  slug: "home",
  path: "/",
  title: "Home",
  seo: {
    title: "shakilxvs · Software, stores and brands for growing teams",
    description:
      "shakilxvs is a product and technology studio. We design, build and grow software, commerce and digital brands. Founded by Shakil Ahmed.",
  },
  sections: [
    { type: "home.hero" },
    { type: "logos" },
    { type: "home.practices" },
    { type: "home.work" },
    { type: "testimonial" },
    { type: "home.process" },
    { type: "home.founder" },
    { type: "home.team" },
    { type: "home.log" },
    { type: "home.insights" },
    { type: "cta" },
  ],
};

export const defs = homeDefs;
export const pages = [homePage];
