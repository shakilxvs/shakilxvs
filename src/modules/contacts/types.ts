/** Contact types and sources. Plain values, safe to import in the browser. */

/** Who a contact is to the studio. The owner can always change it. */
export const CONTACT_TYPES = ["general", "applicant", "client"] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];

/** Where the studio first heard from a contact. */
export const CONTACT_SOURCES = [
  "application",
  "inquiry",
  "contact",
  "order",
  "payment",
  "newsletter",
  "assistant",
  "review",
  "import",
  "manual",
] as const;
export type ContactSource = (typeof CONTACT_SOURCES)[number];
