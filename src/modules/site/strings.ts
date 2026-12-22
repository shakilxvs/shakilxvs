/**
 * Microcopy registry (Phase 5c): UI labels, buttons and form messages. Keys and defaults live
 * here (today's exact text); `site_strings` rows override them. A missing or empty override
 * falls back to the default, and an unknown key falls back to the key itself, so the site never
 * renders blank. `{name}` placeholders are filled by fmt(). Pure module.
 */
export type StringDef = { group: string; default: string; hint?: string };

export const STRING_DEFS = {
  // Header and accessibility
  "a11y.skip_to_content": { group: "Header", default: "Skip to content" },
  "nav.home_aria": { group: "Header", default: "shakilxvs home", hint: "Screen-reader label of the logo link." },
  "nav.main_aria": { group: "Header", default: "Main" },
  "nav.menu_open": { group: "Header", default: "Open menu" },
  "nav.menu_close": { group: "Header", default: "Close menu" },
  "theme_toggle.group": { group: "Header", default: "Appearance" },
  "theme_toggle.system": { group: "Header", default: "Match system appearance" },
  "theme_toggle.light": { group: "Header", default: "Light appearance" },
  "theme_toggle.dark": { group: "Header", default: "Dark appearance" },

  // Newsletter (footer)
  "form.newsletter.aria": { group: "Newsletter", default: "Studio updates" },
  "form.newsletter.label": { group: "Newsletter", default: "Studio updates, a few times a month" },
  "form.newsletter.placeholder": { group: "Newsletter", default: "you@example.com" },
  "form.newsletter.submit": { group: "Newsletter", default: "Subscribe" },
  "form.newsletter.consent": { group: "Newsletter", default: "Email me updates. I can unsubscribe in one click. See the" },
  "form.newsletter.privacy_link": { group: "Newsletter", default: "privacy notice" },
  "form.newsletter.success": { group: "Newsletter", default: "Almost there: check your inbox and press the button to confirm." },
  "form.newsletter.err.email": { group: "Newsletter", default: "Add a valid email address." },
  "form.newsletter.err.consent": { group: "Newsletter", default: "Tick the box to agree to updates." },
  "form.newsletter.err.closed": { group: "Newsletter", default: "Sign-ups open soon. Please try again later." },
  "form.newsletter.err.failed": { group: "Newsletter", default: "We couldn't sign you up just now. Please try again later." },
  "subscribe.confirm.success": { group: "Newsletter", default: "You're subscribed. Thanks!" },
  "subscribe.confirm.err.expired": { group: "Newsletter", default: "This link has expired. Sign up again and we'll send a fresh one." },
  "subscribe.confirm.err.invalid": { group: "Newsletter", default: "This link isn't valid. It may have been used already." },
  "subscribe.unsub.success": { group: "Newsletter", default: "You're unsubscribed. You won't get any more updates from us." },
  "subscribe.unsub.err.invalid": {
    group: "Newsletter",
    default: "This unsubscribe link isn't valid. Reply to any of our emails and we'll remove you by hand.",
  },

  // Common form words
  "form.common.sending": { group: "Forms", default: "Sending…" },
  "form.common.continue": { group: "Forms", default: "Continue" },
  "form.common.back": { group: "Forms", default: "Back" },
  "form.common.edit": { group: "Forms", default: "Edit" },
  "form.common.name": { group: "Forms", default: "Name" },
  "form.common.email": { group: "Forms", default: "Email" },
  "form.common.err.generic": { group: "Forms", default: "Something went wrong. Please try again." },
  "form.common.err.fields": { group: "Forms", default: "Some answers need a look." },
  "form.common.err.rate_limit": { group: "Forms", default: "Too many attempts. Please try again in {minutes}." },
  "form.common.err.turnstile": { group: "Forms", default: "We could not confirm you are human. Please reload the page and try again." },

  // Project brief (contact)
  "form.contact.aria": { group: "Contact form", default: "Project brief" },
  "form.contact.progress_aria": { group: "Contact form", default: "Progress" },
  "form.contact.step.type": { group: "Contact form", default: "What do you need?" },
  "form.contact.step.scope": { group: "Contact form", default: "What's in scope?" },
  "form.contact.step.scope_hint": { group: "Contact form", default: "Pick any that apply" },
  "form.contact.budget_label": { group: "Contact form", default: "Budget, in USD" },
  "form.contact.step.timeline": { group: "Contact form", default: "When would you like to start?" },
  "form.contact.deadline_label": { group: "Contact form", default: "Hard deadline, if any" },
  "form.contact.deadline_placeholder": { group: "Contact form", default: "For example, a launch event on 1 June" },
  "form.contact.step.details": { group: "Contact form", default: "How do we reach you?" },
  "form.contact.company": { group: "Contact form", default: "Company, optional" },
  "form.contact.message": { group: "Contact form", default: "Anything else we should know?" },
  "form.contact.step.review": { group: "Contact form", default: "Check and send" },
  "form.contact.consent": {
    group: "Contact form",
    default: "I agree to the privacy notice. We use these answers only to reply to this inquiry.",
  },
  "form.contact.step_counter": { group: "Contact form", default: "Step {n} of {total}" },
  "form.contact.submit": { group: "Contact form", default: "Send inquiry" },
  "form.contact.err.consent": { group: "Contact form", default: "Please agree to the privacy notice." },
  "form.contact.success.title": { group: "Contact form", default: "Thanks, {first}." },
  "form.contact.success.reply_to": { group: "Contact form", default: "We'll reply to {email} with next steps." },
  "form.contact.success.reference": { group: "Contact form", default: "Your reference: {ref}" },
  "form.contact.success.see_work": { group: "Contact form", default: "See our work" },
  "form.contact.success.again": { group: "Contact form", default: "Start another inquiry" },

  // Cards and small UI labels
  "ui.min_read": { group: "Cards", default: "min read" },
  "ui.sample": { group: "Cards", default: "Sample" },
  "ui.sample_data": { group: "Cards", default: "Sample data" },
  "home.hero_tabs_aria": { group: "Cards", default: "What we build" },
} as const satisfies Record<string, StringDef>;

export type StringKey = keyof typeof STRING_DEFS;
export type Strings = Record<StringKey, string>;

export const STRING_KEYS = Object.keys(STRING_DEFS) as StringKey[];

export function isStringKey(k: string): k is StringKey {
  return Object.hasOwn(STRING_DEFS, k);
}

/** Defaults with any non-empty overrides on top. Unknown override keys are ignored. */
export function resolveStrings(overrides: Record<string, string | null | undefined> = {}): Strings {
  const out = {} as Strings;
  for (const k of STRING_KEYS) {
    const v = overrides[k];
    out[k] = typeof v === "string" && v.trim() ? v : STRING_DEFS[k].default;
  }
  return out;
}

/** One string by key: the override, the default, or the key itself as a last resort. */
export function t(strings: Partial<Record<string, string>>, key: string, vars?: Record<string, string | number>): string {
  const raw = strings[key] || (isStringKey(key) ? STRING_DEFS[key].default : key);
  return vars ? fmt(raw, vars) : raw;
}

/** Fills `{name}` placeholders; unknown ones stay as written. */
export function fmt(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** A subset of strings for a client component (keeps its props small). */
export function pick<K extends StringKey>(strings: Strings, prefix: string | K[]): Pick<Strings, K> {
  const keys = (Array.isArray(prefix) ? prefix : STRING_KEYS.filter((k) => k.startsWith(prefix))) as K[];
  return Object.fromEntries(keys.map((k) => [k, strings[k]])) as Pick<Strings, K>;
}
