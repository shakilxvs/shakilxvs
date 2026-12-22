import type { FaqItem, ImageRef, SeoFields } from "@/lib/db/schema";
/**
 * Practice catalogue (docs/FEATURE-ROADMAP.md). Shaped like the future `services` table so
 * Phase 5 can move it to the CMS without touching pages: read it through ./queries only.
 */

export type Pastel = 1 | 2 | 3 | 4 | 5 | 6;

export type Faq = FaqItem;
export type Step = { title: string; text: string };

export type Practice = {
  slug: string;
  name: string;
  /** Pastel tile colour, in nav order (p1..p6). */
  pastel: Pastel;
  /** One short line for cards. */
  short: string;
  /** Hero headline on the practice page. */
  headline: string;
  /** One line under the headline, also the meta description. */
  lead: string;
  /** What the practice covers (cards on the practice page). */
  includes: { title: string; text: string }[];
  /** What the client receives. */
  deliverables: string[];
  /** Tools used inside projects. Tools, not what we sell. */
  tools: string[];
  /** Search phrases this practice answers (JSON-LD serviceType). */
  serviceTypes: string[];
  /** Grouping above the practice, e.g. "Build". Empty = none. */
  category: string;
  /** Hero image or illustration. Null = none. */
  image: ImageRef | null;
  /** Questions specific to this practice. The shared FAQS still apply. May be empty. */
  faqs: Faq[];
  /** Project slugs to show with this practice, in order. Unknown or unpublished ones are the renderer's to skip. */
  relatedProjects: string[];
  order: number;
  /** Own search fields (admin); empty = name and lead. */
  seo?: SeoFields | null;
};

/** Fields added in 0019 (D3). Seed entries may leave them out. */
type PracticeSeed = Omit<Practice, "category" | "image" | "faqs" | "relatedProjects"> &
  Partial<Pick<Practice, "category" | "image" | "faqs" | "relatedProjects">>;

const withPracticeDefaults = (p: PracticeSeed): Practice => ({ category: "", image: null, faqs: [], relatedProjects: [], ...p });

export const PROCESS: Step[] = [
  { title: "Talk", text: "Goals, users and limits, in one call." },
  { title: "Scope", text: "A clickable prototype and a fixed quote." },
  { title: "Build", text: "Working software every sprint." },
  { title: "Launch and grow", text: "Ship, measure, keep improving." },
];

/** Shared answers shown on every practice page. */
export const FAQS: Faq[] = [
  { q: "How do you price a project?", a: "A fixed quote after a short discovery phase. Bigger builds are split into phases." },
  { q: "Who owns the code?", a: "You do. Code, accounts and designs sit in your name from day one." },
  { q: "Can you work with our team?", a: "Yes. We join your tools, your repository and your routines." },
  { q: "What if the scope changes?", a: "We agree the change, its cost and its timing in writing before we build it." },
  { q: "What happens after launch?", a: "A support period, then an optional monthly retainer." },
  { q: "Where are you based?", a: "Dhaka, Bangladesh (UTC+6). We agree overlap hours at kickoff." },
];

/** Advisory is an engagement model offered on every practice, not a separate practice. */
export const ADVISORY = {
  title: "Advisory",
  text: "Audits, technical consulting and discovery sprints, on any practice.",
};

const PRACTICE_SEEDS: PracticeSeed[] = [
  {
    slug: "product-engineering",
    name: "Product Engineering",
    pastel: 1,
    short: "SaaS, web apps and business software.",
    headline: "Software your team runs on.",
    lead: "SaaS products, web apps and custom business software, from first prototype to daily use.",
    includes: [
      { title: "SaaS products", text: "Accounts, billing and dashboards, built to grow." },
      { title: "Business software", text: "CRM, POS, inventory and warehouse tools." },
      { title: "Web apps", text: "Fast, accessible apps that work on every screen." },
      { title: "APIs and integrations", text: "Connect the tools you already pay for." },
    ],
    deliverables: ["Code in your repository", "Accounts in your name", "Design files", "Technical docs", "Automated tests", "Deployment pipeline"],
    tools: ["TypeScript", "Next.js", "React", "Node.js", "Postgres"],
    serviceTypes: ["SaaS development", "Custom software development", "Web application development", "API integration"],
    order: 1,
  },
  {
    slug: "commerce-engineering",
    name: "Commerce Engineering",
    pastel: 2,
    short: "Stores, checkout and the ops behind them.",
    headline: "Stores that sell and scale.",
    lead: "E-commerce builds, headless storefronts and the order tools behind them.",
    includes: [
      { title: "Store builds", text: "Theme or headless, set up to sell from day one." },
      { title: "Checkout and payments", text: "Fewer steps between cart and order." },
      { title: "Ops tooling", text: "Orders, stock and fulfilment in one place." },
      { title: "Commerce growth", text: "Speed, search and conversion work after launch." },
    ],
    deliverables: ["Store in your account", "Theme or storefront code", "Product data setup", "Payment and shipping setup", "Staff training", "Launch checklist"],
    tools: ["Shopify", "WooCommerce", "Headless storefronts"],
    serviceTypes: ["E-commerce development", "Shopify development", "Headless commerce"],
    order: 2,
  },
  {
    slug: "websites-platforms",
    name: "Websites & Platforms",
    pastel: 3,
    short: "Company sites, rebuilds and migrations.",
    headline: "Sites that load fast and earn trust.",
    lead: "Company and business websites, rebuilds and platform moves, with a CMS your team can use.",
    includes: [
      { title: "Company websites", text: "Clear pages that turn visits into enquiries." },
      { title: "Rebuilds", text: "Modern stacks without losing your search traffic." },
      { title: "CMS setup", text: "Edit pages yourself, no developer needed." },
      { title: "Platform moves", text: "Content and redirects moved with care." },
    ],
    deliverables: ["Site in your account", "Editable CMS", "Redirect map", "SEO basics", "Analytics setup", "Editor guide"],
    tools: ["Next.js", "WordPress", "Headless CMS", "Vercel"],
    serviceTypes: ["Website development", "Website redesign", "CMS development"],
    order: 3,
  },
  {
    slug: "ai-automation",
    name: "AI & Automation",
    pastel: 4,
    short: "Assistants and workflows that save hours.",
    headline: "Automation that saves real hours.",
    lead: "AI features, internal assistants and workflow automation, with a person in the loop.",
    includes: [
      { title: "AI features", text: "Search, drafting and summaries inside your product." },
      { title: "Internal assistants", text: "Answers from your own docs and data." },
      { title: "Workflow automation", text: "Repetitive steps done for you, with approvals." },
      { title: "AI integrations", text: "Connect models to the tools you use." },
    ],
    deliverables: ["Working automation", "Prompt and model setup", "Approval steps", "Usage and cost limits", "Run logs", "Team handover"],
    tools: ["Claude", "OpenAI", "Vercel AI SDK"],
    serviceTypes: ["AI integration", "Workflow automation", "AI assistant development"],
    order: 4,
  },
  {
    slug: "growth-marketing",
    name: "Growth Marketing",
    pastel: 5,
    short: "SEO, ads and social, measured in sales.",
    headline: "Growth you can measure.",
    lead: "SEO, paid ads, social media and strategy, reported in leads and sales.",
    includes: [
      { title: "SEO", text: "Technical fixes, content and search visibility." },
      { title: "Paid ads", text: "Meta and Google campaigns with clear tracking." },
      { title: "Social media", text: "Plans and content for the channels that matter." },
      { title: "Strategy", text: "A plan tied to numbers you already track." },
    ],
    deliverables: ["Tracking setup", "Campaign plan", "Ad accounts in your name", "Monthly report", "Content calendar", "Search audit"],
    tools: ["Google Analytics", "Search Console", "Meta Ads", "Google Ads"],
    serviceTypes: ["SEO services", "Paid advertising", "Social media marketing", "Digital marketing strategy"],
    order: 5,
  },
  {
    slug: "creative-studio",
    name: "Creative Studio",
    pastel: 6,
    short: "Brand, video and motion.",
    headline: "Brand, video and motion.",
    lead: "Brand visuals, video editing, motion graphics and illustration for launches and campaigns.",
    includes: [
      { title: "Brand visuals", text: "Logos, colour and type that hold together." },
      { title: "Video editing", text: "Cuts for ads, reels and product demos." },
      { title: "Motion graphics", text: "Animated titles, explainers and UI motion." },
      { title: "Illustration", text: "Custom art for sites, decks and campaigns." },
    ],
    deliverables: ["Source files", "Brand guide", "Export sets per channel", "Motion templates", "Usage rights", "Asset library"],
    tools: ["Figma", "After Effects", "Premiere Pro", "Illustrator"],
    serviceTypes: ["Brand design", "Video editing", "Motion graphics", "Illustration"],
    order: 6,
  },
];

export const PRACTICES: Practice[] = PRACTICE_SEEDS.map(withPracticeDefaults);
