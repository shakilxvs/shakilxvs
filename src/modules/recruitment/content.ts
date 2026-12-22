/**
 * Roles and departments. Shaped like the future `jobs` table (Phase 6); pages read it through
 * ./queries only. There are NO real open roles today: every job below is a prototype sample
 * (`sample: true`), shown only while `showPlaceholders` is on and kept out of search.
 */
import type { Department, HiringStep, Job } from "./types";

/** Departments in display order. A department with no visible roles shows the empty state. */
export const DEPARTMENTS: Department[] = [
  { slug: "engineering", name: "Engineering" },
  { slug: "design", name: "Design" },
  { slug: "ai-automation", name: "AI & Automation" },
  { slug: "growth", name: "Growth" },
  { slug: "creative", name: "Creative" },
  { slug: "operations", name: "Operations" },
];

/** How we hire: the default process for every role. */
export const HIRING_STEPS: HiringStep[] = [
  { title: "Apply", text: "A short form and your CV." },
  { title: "Screening", text: "We read every application." },
  { title: "Interview", text: "A conversation about real work." },
  { title: "Offer", text: "Then onboarding in the team hub." },
];

/** After you apply: the stages an application moves through. */
export const APPLICATION_PIPELINE: HiringStep[] = [
  { title: "Applied", text: "Your answers are with us." },
  { title: "Screening", text: "We reply either way." },
  { title: "Interview", text: "Talk with the people you would work with." },
  { title: "Offer", text: "Terms agreed in writing." },
  { title: "Onboarding", text: "An invite to the team hub." },
];

const SAMPLE = {
  location: "Remote",
  remote: "remote",
  employmentType: "FULL_TIME",
  process: HIRING_STEPS,
  postedAt: "2026-12-01",
  sample: true,
} as const;

export const JOBS: Job[] = [
  {
    ...SAMPLE,
    slug: "senior-full-stack-engineer",
    title: "Senior Full-stack Engineer",
    department: "engineering",
    summary: "Build client products end to end, from the database to the screen.",
    responsibilities: ["Build client products end to end.", "Ship in small, reviewed steps.", "Shape scope with clients directly."],
    requirements: ["Years of shipping production web apps.", "Strong TypeScript, React and SQL.", "Clear written English."],
    niceToHave: ["Commerce or operations software.", "AI features in production.", "Some mobile work."],
  },
  {
    ...SAMPLE,
    slug: "mobile-engineer",
    title: "Mobile Engineer",
    department: "engineering",
    summary: "Build the mobile apps our clients' customers and teams use every day.",
    responsibilities: ["Build and ship iOS and Android apps.", "Work with designers on every screen.", "Keep releases small and steady."],
    requirements: ["Shipped apps in the stores.", "Strong React Native or native skills.", "Clear written English."],
    niceToHave: ["Offline-first apps.", "Payments in apps.", "Some web work."],
  },
  {
    ...SAMPLE,
    slug: "product-designer",
    title: "Product Designer",
    department: "design",
    summary: "Design products and sites from first sketch to shipped screen.",
    responsibilities: ["Design flows, screens and systems.", "Test ideas with real users.", "Work closely with engineers."],
    requirements: ["A portfolio of shipped products.", "Strong Figma and prototyping.", "Clear written English."],
    niceToHave: ["Commerce or dashboards.", "Motion basics.", "Some front-end code."],
  },
  {
    ...SAMPLE,
    slug: "ai-engineer",
    title: "AI Engineer",
    department: "ai-automation",
    summary: "Build assistants and automations that do real work for our clients.",
    responsibilities: ["Build assistants and workflows.", "Measure what works and what does not.", "Keep people in the loop."],
    requirements: ["LLM features in production.", "Strong TypeScript or Python.", "Clear written English."],
    niceToHave: ["Retrieval and evaluation.", "Support or operations tools.", "Some front-end work."],
  },
  {
    ...SAMPLE,
    slug: "growth-marketer",
    title: "Growth Marketer",
    department: "growth",
    summary: "Plan and run search, ads and social for our clients.",
    responsibilities: ["Plan and run campaigns.", "Report results in plain words.", "Work with design on every asset."],
    requirements: ["Campaigns you ran and measured.", "Strong analytics habits.", "Clear written English."],
    niceToHave: ["Commerce growth.", "SEO for new sites.", "Some copywriting."],
  },
  {
    ...SAMPLE,
    slug: "motion-designer",
    title: "Motion Designer",
    department: "creative",
    summary: "Make motion, video and visuals for brands and products.",
    responsibilities: ["Make motion for products and brands.", "Edit short video for social.", "Keep files tidy and reusable."],
    requirements: ["A reel of shipped work.", "Strong After Effects or similar.", "Clear written English."],
    niceToHave: ["3D basics.", "Product UI motion.", "Some illustration."],
  },
];
