import { BUDGET_KEYS, PROJECT_TYPES, SCOPE_KEYS, TIMELINE_IDS } from "@/modules/inquiries/options";
import { STRING_DEFS, pick, splitAtLink, type StringKey, type Strings } from "@/modules/site/strings";

const CHOICE_KEYS = [
  ...PROJECT_TYPES.flatMap((x) => [`form.contact.type.${x.value}`, `form.contact.type_hint.${x.value}`]),
  ...Object.values(SCOPE_KEYS),
  ...Object.values(BUDGET_KEYS),
  ...Object.values(TIMELINE_IDS).flatMap((id) => [`form.contact.timeline.${id}`, `form.contact.timeline_hint.${id}`]),
] as StringKey[];

/**
 * Microcopy keys the contact forms render (Admin → Texts): the project brief and the short
 * forms. Kept out of the client components so the server can import the list as a value and
 * pass only these keys.
 */
export const BRIEF_LABEL_KEYS = [
  "form.contact.aria",
  "form.contact.progress_aria",
  "form.contact.step.type",
  "form.contact.step.scope",
  "form.contact.step.scope_hint",
  "form.contact.budget_label",
  "form.contact.step.timeline",
  "form.contact.deadline_label",
  "form.contact.deadline_placeholder",
  "form.contact.step.details",
  "form.contact.company",
  "form.contact.message",
  "form.contact.step.review",
  "form.contact.consent_before",
  "form.contact.privacy_link",
  "form.contact.consent_after",
  "form.contact.opt_in",
  "form.contact.step_counter",
  "form.contact.step_named",
  "form.contact.submit",
  "form.contact.sending",
  "form.contact.err.consent",
  "form.contact.err.type",
  "form.contact.err.budget",
  "form.contact.err.timeline",
  "form.contact.err.details",
  "form.contact.err.name",
  "form.contact.err.email",
  "form.contact.success.title",
  "form.contact.success.title_anon",
  "form.contact.success.reply_to",
  "form.contact.success.inbox",
  "form.contact.success.reference",
  "form.contact.success.see_work",
  "form.contact.success.again",
  "form.contact.reply_window",
  "form.contact.progress.type",
  "form.contact.progress.scope",
  "form.contact.progress.timeline",
  "form.contact.progress.details",
  "form.contact.progress.review",
  "form.contact.review.type",
  "form.contact.review.scope",
  "form.contact.review.budget",
  "form.contact.review.start",
  "form.contact.review.contact",
  "form.contact.review.message",
  "form.contact.review.not_chosen",
  "form.contact.review.not_specified",
  "form.contact.review.budget_value",
  "form.contact.review.deadline",
  "form.contact.review.no_message",
  "contact.picker_title",
  "contact.form.send",
  "contact.form.send_support",
  "contact.form.again",
  "contact.form.required_note",
  "contact.form.choose",
  "contact.form.err.fields",
  "contact.form.err.message",
  "contact.form.err.required",
  "contact.form.err.pick",
  "form.common.continue",
  "form.common.back",
  "form.common.edit",
  "form.common.name",
  "form.common.email",
  "form.common.err.generic",
] as const satisfies readonly StringKey[];

export type BriefLabelKey = (typeof BRIEF_LABEL_KEYS)[number];
/** The labels above plus the brief's choices (`form.contact.type.<value>` and the like). */
export type BriefLabels = Pick<Strings, BriefLabelKey> & Partial<Record<string, string>>;

export const BRIEF_LABEL_DEFAULTS = Object.fromEntries(
  [...BRIEF_LABEL_KEYS, ...CHOICE_KEYS].map((k) => [k, STRING_DEFS[k].default]),
) as BriefLabels;

const SPLIT = ["form.contact.consent_before", "form.contact.privacy_link", "form.contact.consent_after"] as const;

/**
 * The contact forms' labels from the resolved strings. A consent sentence saved before it was
 * split around its link (the retired `form.contact.consent`) still shows as saved, until one of
 * the three new parts is edited.
 */
export function briefLabels(s: Strings): BriefLabels {
  const out: BriefLabels = { ...pick(s, [...BRIEF_LABEL_KEYS]), ...pick(s, CHOICE_KEYS) };
  const legacy = s["form.contact.consent"];
  if (legacy !== STRING_DEFS["form.contact.consent"].default && SPLIT.every((k) => s[k] === STRING_DEFS[k].default)) {
    const { before, link, after } = splitAtLink(legacy, "privacy notice");
    Object.assign(out, { "form.contact.consent_before": before, "form.contact.privacy_link": link, "form.contact.consent_after": after });
  }
  return out;
}
