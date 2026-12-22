import { STRING_DEFS, type StringKey, type Strings } from "@/modules/site/strings";

/**
 * Microcopy keys the pay page's client components render (Admin → Texts). Kept out of the
 * client module so the server page can import the list as a value and pass only these keys.
 */
export const PAY_CLIENT_KEYS = [
  "pay.methods_aria",
  "pay.details_aria",
  "pay.copy",
  "pay.copied",
  "pay.copy_aria",
  "pay.copy_prompt",
  "pay.print",
  "pay.pay_link",
  "pay.qr_alt",
  "pay.qr_hint",
  "pay.unlock.aria",
  "pay.unlock.email",
  "pay.unlock.submit",
  "pay.unlock.checking",
  "pay.proof.aria",
  "pay.proof.method",
  "pay.proof.amount",
  "pay.proof.sent_on",
  "pay.proof.tx",
  "pay.proof.tx_hint",
  "pay.proof.payer",
  "pay.proof.payer_hint",
  "pay.proof.file",
  "pay.proof.file_hint",
  "pay.proof.file_selected",
  "pay.proof.note",
  "pay.proof.optional",
  "pay.proof.submit",
  "pay.proof.footer",
  "pay.proof.err.network",
  "form.common.sending",
  "form.common.err.generic",
] as const satisfies readonly StringKey[];

export type PayLabels = Pick<Strings, (typeof PAY_CLIENT_KEYS)[number]>;

export const PAY_LABEL_DEFAULTS = Object.fromEntries(PAY_CLIENT_KEYS.map((k) => [k, STRING_DEFS[k].default])) as PayLabels;
