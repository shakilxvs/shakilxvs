/** The words a review form shows (Admin → Texts, Review page). */
export const REVIEW_LABEL_KEYS = {
  rating: "review.rating",
  ratingN: "review.rating_n",
  quote: "review.quote",
  quoteHint: "review.quote_hint",
  name: "review.name",
  role: "review.role",
  company: "review.company",
  optional: "review.optional",
  photo: "review.photo",
  photoHint: "review.photo_hint",
  photoUpload: "review.photo_upload",
  photoUploading: "review.photo_uploading",
  photoRemove: "review.photo_remove",
  photoDone: "review.photo_done",
  photoOff: "review.photo_off",
  photoErrType: "review.photo_err_type",
  photoErrSize: "review.photo_err_size",
  photoErrUpload: "review.photo_err_upload",
  consent: "review.consent",
  consentHint: "review.consent_hint",
  send: "review.send",
  sending: "review.sending",
  thanksTitle: "review.thanks_title",
  thanksText: "review.thanks_text",
} as const;

export type ReviewLabels = Record<keyof typeof REVIEW_LABEL_KEYS, string>;

/** Picks the form's labels out of the site strings. */
export function reviewLabels(t: Record<string, string>): ReviewLabels {
  return Object.fromEntries(Object.entries(REVIEW_LABEL_KEYS).map(([k, key]) => [k, t[key] ?? ""])) as ReviewLabels;
}
