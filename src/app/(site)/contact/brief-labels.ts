import { STRING_DEFS, type StringKey, type Strings } from "@/modules/site/strings";

/**
 * Microcopy keys the project brief form renders (Admin → Strings). Kept out of the client
 * component so the server can import the list as a value and pass only these keys.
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
  "form.contact.consent",
  "form.contact.step_counter",
  "form.contact.step_named",
  "form.contact.submit",
  "form.contact.err.consent",
  "form.contact.success.title",
  "form.contact.success.reply_to",
  "form.contact.success.reference",
  "form.contact.success.see_work",
  "form.contact.success.again",
  "form.common.continue",
  "form.common.back",
  "form.common.edit",
  "form.common.name",
  "form.common.email",
  "form.common.err.generic",
] as const satisfies readonly StringKey[];

export type BriefLabelKey = (typeof BRIEF_LABEL_KEYS)[number];
export type BriefLabels = Pick<Strings, BriefLabelKey>;

export const BRIEF_LABEL_DEFAULTS = Object.fromEntries(
  BRIEF_LABEL_KEYS.map((k) => [k, STRING_DEFS[k].default]),
) as BriefLabels;
