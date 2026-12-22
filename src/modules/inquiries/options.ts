/**
 * Project-brief options and per-step checks. Zod-free on purpose: the multi-step form
 * imports this on the client, and the server re-validates everything with ./schema.
 */

export const PROJECT_TYPES = [
  { value: "new", label: "New product or app", hint: "SaaS, web app or custom software" },
  { value: "ops", label: "Software for operations", hint: "WMS, ERP, CRM or internal tools" },
  { value: "store", label: "Online store", hint: "New store, rebuild or growth" },
  { value: "site", label: "Website", hint: "Company site or a rebuild" },
  { value: "ai", label: "AI or automation", hint: "Assistants and workflows" },
  { value: "growth", label: "Marketing and growth", hint: "SEO, ads and social" },
  { value: "brand", label: "Brand and creative", hint: "Visuals, video and motion" },
  { value: "unsure", label: "Not sure yet", hint: "Describe it and we'll route it" },
] as const;

export const SCOPES = [
  "Strategy and discovery",
  "Design",
  "Development",
  "Content",
  "Launch and marketing",
  "Ongoing support",
] as const;

/** Budget ranges in USD. */
export const BUDGETS = ["Under 5,000", "5,000 to 15,000", "15,000 to 40,000", "Over 40,000", "Not sure yet"] as const;

export const TIMELINES = [
  { value: "As soon as possible", hint: "Within the next few weeks" },
  { value: "In 1 to 3 months", hint: "Planning for this quarter" },
  { value: "In 3 to 6 months", hint: "Budget or timing still forming" },
  { value: "Just exploring", hint: "Gathering ideas and options" },
] as const;

export const BRIEF_STEPS = ["Type", "Scope", "Timeline", "Details", "Review"] as const;

export type BriefValues = {
  type: string;
  scope: string[];
  budget: string;
  timeline: string;
  deadline: string;
  name: string;
  email: string;
  company: string;
  message: string;
};

export const EMPTY_BRIEF: BriefValues = {
  type: "",
  scope: [],
  budget: "",
  timeline: "",
  deadline: "",
  name: "",
  email: "",
  company: "",
  message: "",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Client-side check for one step (1-based). Returns an error message or "". */
export function validateBriefStep(step: number, v: BriefValues): string {
  if (step === 1 && !PROJECT_TYPES.some((t) => t.value === v.type)) return "Pick the closest option, or Not sure yet.";
  if (step === 2 && !(BUDGETS as readonly string[]).includes(v.budget)) return "Pick a budget range, or Not sure yet.";
  if (step === 3 && !TIMELINES.some((t) => t.value === v.timeline)) return "Pick when you would like to start.";
  if (step === 4 && (!v.name.trim() || !EMAIL_RE.test(v.email.trim()))) return "Add your name and a valid email so we can reply.";
  return "";
}
