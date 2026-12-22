/**
 * Project-brief options and per-step checks. Zod-free on purpose: the multi-step form
 * imports this on the client, and the server re-validates everything with ./schema.
 * The values below are what is stored; what visitors read comes from Admin → Texts
 * (Contact form choices) under the keys mapped here, with these as the defaults.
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

/** Text keys of the scope choices, by stored value. */
export const SCOPE_KEYS: Record<(typeof SCOPES)[number], string> = {
  "Strategy and discovery": "form.contact.scope.strategy",
  Design: "form.contact.scope.design",
  Development: "form.contact.scope.development",
  Content: "form.contact.scope.content",
  "Launch and marketing": "form.contact.scope.launch",
  "Ongoing support": "form.contact.scope.support",
};

/** Budget ranges in USD. */
export const BUDGETS = ["Under 5,000", "5,000 to 15,000", "15,000 to 40,000", "Over 40,000", "Not sure yet"] as const;

/** Text keys of the budget choices, by stored value. */
export const BUDGET_KEYS: Record<(typeof BUDGETS)[number], string> = {
  "Under 5,000": "form.contact.budget.under_5k",
  "5,000 to 15,000": "form.contact.budget.5k_15k",
  "15,000 to 40,000": "form.contact.budget.15k_40k",
  "Over 40,000": "form.contact.budget.over_40k",
  "Not sure yet": "form.contact.budget.unsure",
};

export const TIMELINES = [
  { value: "As soon as possible", hint: "Within the next few weeks" },
  { value: "In 1 to 3 months", hint: "Planning for this quarter" },
  { value: "In 3 to 6 months", hint: "Budget or timing still forming" },
  { value: "Just exploring", hint: "Gathering ideas and options" },
] as const;

/** Text ids of the timeline choices (`form.contact.timeline.<id>` and `form.contact.timeline_hint.<id>`), by stored value. */
export const TIMELINE_IDS: Record<(typeof TIMELINES)[number]["value"], string> = {
  "As soon as possible": "asap",
  "In 1 to 3 months": "1_3m",
  "In 3 to 6 months": "3_6m",
  "Just exploring": "exploring",
};

export const BRIEF_STEPS = ["Type", "Scope", "Timeline", "Details", "Review"] as const;

/** Text keys of the progress-bar labels, in step order (defaults: BRIEF_STEPS). */
export const BRIEF_STEP_KEYS = [
  "form.contact.progress.type",
  "form.contact.progress.scope",
  "form.contact.progress.timeline",
  "form.contact.progress.details",
  "form.contact.progress.review",
] as const;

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

/** Step messages; the form passes its Admin → Texts values, these are the defaults. */
const STEP_ERRORS = {
  "form.contact.err.type": "Pick the closest option, or Not sure yet.",
  "form.contact.err.budget": "Pick a budget range, or Not sure yet.",
  "form.contact.err.timeline": "Pick when you would like to start.",
  "form.contact.err.details": "Add your name and a valid email so we can reply.",
} as const;

export type BriefStepErrorKey = keyof typeof STEP_ERRORS;
export const BRIEF_STEP_ERROR_KEYS = Object.keys(STEP_ERRORS) as BriefStepErrorKey[];

/** Client-side check for one step (1-based). Returns an error message or "". */
export function validateBriefStep(step: number, v: BriefValues, msg: Partial<Record<BriefStepErrorKey, string>> = {}): string {
  const m = (k: BriefStepErrorKey) => msg[k] || STEP_ERRORS[k];
  if (step === 1 && !PROJECT_TYPES.some((t) => t.value === v.type)) return m("form.contact.err.type");
  if (step === 2 && !(BUDGETS as readonly string[]).includes(v.budget)) return m("form.contact.err.budget");
  if (step === 3 && !TIMELINES.some((t) => t.value === v.timeline)) return m("form.contact.err.timeline");
  if (step === 4 && (!v.name.trim() || !EMAIL_RE.test(v.email.trim()))) return m("form.contact.err.details");
  return "";
}
