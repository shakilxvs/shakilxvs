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

  // Careers apply page (/careers/<role>/apply). {role}, {label}, {n} and similar are filled in.
  "apply.meta.title": { group: "Apply page", default: "Apply: {role}", hint: "Browser tab title." },
  "apply.meta.description": { group: "Apply page", default: "How to apply for {role} at {site}." },
  "apply.back": { group: "Apply page", default: "The role", hint: "Link back to the role page." },
  "apply.title": { group: "Apply page", default: "Apply" },
  "apply.form_aria": { group: "Apply page", default: "Apply for {role}", hint: "Screen-reader name of the form." },
  "apply.name": { group: "Apply page", default: "Full name" },
  "apply.email": { group: "Apply page", default: "Email" },
  "apply.optional": { group: "Apply page", default: "Optional", hint: "Shown after the label of a question that can be left blank." },
  "apply.max_choices": { group: "Apply page", default: "(up to {n})", hint: "After a multiple-choice question with a limit." },
  "apply.yes": { group: "Apply page", default: "Yes", hint: "Answer to a yes-or-no question. Stored as Yes." },
  "apply.no": { group: "Apply page", default: "No", hint: "Answer to a yes-or-no question. Stored as No." },
  "apply.choose": { group: "Apply page", default: "Choose one", hint: "Empty dropdown, unless the question sets its own placeholder." },
  "apply.consent": { group: "Apply page", default: "I agree that shakilxvs may store my application to consider me for this role. Read the" },
  "apply.privacy_link": { group: "Apply page", default: "privacy notice" },
  "apply.submit": { group: "Apply page", default: "Send application" },
  "apply.sending": { group: "Apply page", default: "Sending..." },
  "apply.uploading": { group: "Apply page", default: "Uploading..." },
  "apply.trouble": { group: "Apply page", default: "Trouble with the form? Email", hint: "Followed by the studio email address." },
  "apply.success.pill": { group: "Apply page", default: "Sent" },
  "apply.success.title": { group: "Apply page", default: "Application received." },
  "apply.success.body": { group: "Apply page", default: "Thanks for applying for {role}. We read every application and reply either way." },
  "apply.success.reference": { group: "Apply page", default: "Reference {ref}" },
  "apply.next.title": { group: "Apply page", default: "What happens next" },
  "apply.next.1.title": { group: "Apply page", default: "Applied" },
  "apply.next.1.text": { group: "Apply page", default: "Your answers are with us." },
  "apply.next.2.title": { group: "Apply page", default: "Screening" },
  "apply.next.2.text": { group: "Apply page", default: "We reply either way." },
  "apply.next.3.title": { group: "Apply page", default: "Interview" },
  "apply.next.3.text": { group: "Apply page", default: "Talk with the people you would work with." },
  "apply.next.4.title": { group: "Apply page", default: "Offer" },
  "apply.next.4.text": { group: "Apply page", default: "Terms agreed in writing." },
  "apply.next.5.title": { group: "Apply page", default: "Onboarding" },
  "apply.next.5.text": { group: "Apply page", default: "An invite to the team hub." },
  "apply.file.hint": { group: "Apply page", default: "{kinds}, up to {mb} MB.", hint: "Inside the upload box. {kinds} is the file types, {mb} the size limit." },
  "apply.file.hint_many": { group: "Apply page", default: "Up to {n} files. {kinds}, up to {mb} MB each.", hint: "Upload box for a question that takes several files." },
  "apply.file.drop": { group: "Apply page", default: "Drag a file here or", hint: "Upload box, before the choose button." },
  "apply.file.drop_many": { group: "Apply page", default: "Drag files here or" },
  "apply.file.choose": { group: "Apply page", default: "choose a file" },
  "apply.file.choose_many": { group: "Apply page", default: "choose files" },
  "apply.file.release": { group: "Apply page", default: "Drop to upload" },
  "apply.file.remove": { group: "Apply page", default: "Remove", hint: "Button next to an uploaded file." },
  "apply.file.limit": { group: "Apply page", default: "That's the most files this question takes ({n})." },
  "apply.file.wrong_type": { group: "Apply page", default: "Use {kinds}." },
  "apply.file.too_big": { group: "Apply page", default: "Files can be up to {mb} MB." },
  "apply.file.mismatch": { group: "Apply page", default: "That file's contents don't match its type." },
  "apply.file.uploading": { group: "Apply page", default: "Uploading..." },
  "apply.file.done": { group: "Apply page", default: "Uploaded" },
  "apply.file.start_failed": { group: "Apply page", default: "Could not start the upload." },
  "apply.file.failed": { group: "Apply page", default: "The upload didn't go through. Try again." },
  "apply.file.unavailable": {
    group: "Apply page",
    default: "File uploads are not available right now. Send the application, then reply to our email with the file.",
  },
  "apply.err.closed": { group: "Apply page", default: "This role is no longer taking applications." },
  "apply.err.fields": { group: "Apply page", default: "Some answers need a look." },
  "apply.err.email_limit": {
    group: "Apply page",
    default: "We already have applications from this email today. Reply to our email to add anything.",
  },
  "apply.err.upload": { group: "Apply page", default: "A file didn't upload properly." },
  "apply.err.upload_again": { group: "Apply page", default: "Upload the file again." },
  "apply.err.file_check": { group: "Apply page", default: "A file needs a look." },
  "apply.err.file_unchecked": { group: "Apply page", default: "We couldn't check this file just now. Try again in a minute." },
  "apply.err.name": { group: "Apply page", default: "Add your name." },
  "apply.err.name_long": { group: "Apply page", default: "Keep your name under 120 characters." },
  "apply.err.email": { group: "Apply page", default: "Add a valid email so we can reply." },
  "apply.err.consent": { group: "Apply page", default: "Please agree so we can keep your application." },
  "apply.q.required": { group: "Apply page", default: "Answer “{label}”.", hint: "{label} is the question." },
  "apply.q.too_long": { group: "Apply page", default: "Keep “{label}” under {n} characters." },
  "apply.q.email": { group: "Apply page", default: "Use a valid email for “{label}”." },
  "apply.q.phone": { group: "Apply page", default: "Use a phone number like +880 1712 345678 for “{label}”." },
  "apply.q.url": { group: "Apply page", default: "Use a full link starting with https:// for “{label}”." },
  "apply.q.date": { group: "Apply page", default: "Use a date like 2027-01-15 for “{label}”." },
  "apply.q.number": { group: "Apply page", default: "Use a number for “{label}”." },
  "apply.q.min": { group: "Apply page", default: "“{label}” is {n} or more." },
  "apply.q.max": { group: "Apply page", default: "“{label}” is {n} or less." },
  "apply.q.select": { group: "Apply page", default: "Pick an option for “{label}”." },
  "apply.q.multiselect": { group: "Apply page", default: "Pick from the list for “{label}”." },
  "apply.q.max_choices": { group: "Apply page", default: "Pick up to {n} for “{label}”." },
  "apply.q.consent": { group: "Apply page", default: "Tick “{label}” to continue." },
  "apply.q.file_missing": { group: "Apply page", default: "Add a file for “{label}”." },
  "apply.q.file_one": { group: "Apply page", default: "Add one file for “{label}”." },
  "apply.q.file_many": { group: "Apply page", default: "Add up to {n} files for “{label}”." },
  "apply.q.rating": { group: "Apply page", default: "Pick a number from {min} to {max} for “{label}”." },
  "apply.q.file_big": { group: "Apply page", default: "“{label}” is over {n} MB." },
  "apply.q.file_type": { group: "Apply page", default: "“{label}” must be {kinds}." },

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
