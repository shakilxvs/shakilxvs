import { z } from "zod";

/**
 * Everything a visitor reads in the assistant, editable in /admin/assistant (D-022), plus the
 * owner's tone block for the model. Stored as one JSON value on assistant_settings; any field
 * that is missing or invalid falls back to the default below (today's text), so a bad save can
 * never break the widget. Pure and client-safe.
 */
export type AssistantCopy = {
  /** Launcher button and dialog title. */
  launcherLabel: string;
  subtitle: string;
  /** First message in the panel. */
  greeting: string;
  /** Suggested questions shown before the first message. */
  suggestions: string[];
  placeholder: string;
  /** Button under search answers that opens the brief form. */
  handoffLabel: string;
  leadTitle: string;
  sendBriefLabel: string;
  /** Shown under the input; the retention sentence is added automatically. */
  privacyNotice: string;
  /** Tone and instructions block at the top of the system prompt. Fixed safety rules follow it. */
  instructions: string;
  /** Search answers (no model, past the cap, or on errors). */
  fallbackFound: string;
  fallbackOfftopic: string;
  fallbackNotFound: string;
  leadReply: string;
  greetingReply: string;
  /** #rrggbb for buttons and links in the widget; "" uses the site accent. */
  accent: string;
};

export const DEFAULT_COPY: AssistantCopy = {
  launcherLabel: "Ask shakilxvs",
  subtitle: "Answers from our public pages",
  greeting: "Hi, I can help you find the right service, show related work, or start a project brief. What are you working on?",
  suggestions: ["Which service fits my project?", "Show me SaaS work", "Are you hiring?", "I'd like a quote"],
  placeholder: "Ask about services, work or careers",
  handoffLabel: "Start a project",
  leadTitle: "Tell us about your project",
  sendBriefLabel: "Send brief",
  privacyNotice: "Answers come from our public pages and can be wrong. Please don't share passwords or payment details.",
  instructions: [
    "You are the website assistant for shakilxvs, a software, design and growth studio.",
    "Be brief: two to four short sentences, plain English, no headings.",
    "Be warm and direct, and point to the page that answers the question.",
  ].join("\n"),
  fallbackFound: "Here's what I found on the site:",
  fallbackOfftopic: "I can only answer from this website, and I'm not sure it covers that. These pages are the closest matches:",
  fallbackNotFound: "I couldn't find that on our site. You can browse our services or tell us about your project, and we'll reply ourselves.",
  leadReply:
    "Happy to help with a quote. Pricing is fixed after a short discovery call, so the quickest way is to share a few details below. Nothing is sent until you press Send.",
  greetingReply: "Hi! Ask me about our services, past work, insights or open roles, or tell me about your project and I'll help you start a brief.",
  accent: "",
};

const text = (max: number) => z.string().trim().min(1, { error: "Can't be empty." }).max(max, { error: `Keep it under ${max} characters.` });

/** Per-field rules. Shared by the admin form and by resolveCopy (which drops invalid fields). */
export const COPY_FIELDS = {
  launcherLabel: text(40),
  subtitle: text(80),
  greeting: text(400),
  suggestions: z
    .array(text(80))
    .min(1, { error: "Add at least one question." })
    .max(6, { error: "Up to 6 questions." }),
  placeholder: text(80),
  handoffLabel: text(40),
  leadTitle: text(80),
  sendBriefLabel: text(40),
  privacyNotice: text(300),
  instructions: text(1500),
  fallbackFound: text(300),
  fallbackOfftopic: text(300),
  fallbackNotFound: text(300),
  leadReply: text(400),
  greetingReply: text(300),
  accent: z
    .string()
    .trim()
    .regex(/^(#[0-9a-fA-F]{6})?$/, { error: "Use a #rrggbb colour, or leave empty for the site accent." }),
} satisfies Record<keyof AssistantCopy, z.ZodType>;

export const copySchema = z.object(COPY_FIELDS);

/** Stored value → complete copy. Unknown keys are ignored; a missing or invalid field gets its default. */
export function resolveCopy(stored: unknown): AssistantCopy {
  const src = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  const out = { ...DEFAULT_COPY } as Record<keyof AssistantCopy, unknown>;
  for (const key of Object.keys(COPY_FIELDS) as (keyof AssistantCopy)[]) {
    if (!(key in src)) continue;
    const r = COPY_FIELDS[key].safeParse(src[key]);
    if (r.success) out[key] = r.data;
  }
  return out as AssistantCopy;
}

/** What the widget needs in the browser (no model instructions or search-answer text). */
export type PublicCopy = Pick<
  AssistantCopy,
  "launcherLabel" | "subtitle" | "greeting" | "suggestions" | "placeholder" | "handoffLabel" | "leadTitle" | "sendBriefLabel" | "privacyNotice" | "accent"
>;

export function publicCopy(c: AssistantCopy): PublicCopy {
  const { launcherLabel, subtitle, greeting, suggestions, placeholder, handoffLabel, leadTitle, sendBriefLabel, privacyNotice, accent } = c;
  return { launcherLabel, subtitle, greeting, suggestions, placeholder, handoffLabel, leadTitle, sendBriefLabel, privacyNotice, accent };
}

/** CSS variables for a custom accent, with readable text on it (WCAG relative luminance). */
export function accentVars(accent: string): Record<string, string> | undefined {
  if (!/^#[0-9a-fA-F]{6}$/.test(accent)) return undefined;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(accent.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast against white vs near-black: pick whichever is higher.
  const ink = (1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 ? "#ffffff" : "#14111f");
  return { "--accent": accent, "--accent-ink": ink };
}
