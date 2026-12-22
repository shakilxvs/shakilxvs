/**
 * Default copy for system pages and built-in sections, in one place (D-022: public copy is
 * never scattered through components). On the public site the 404/500 text is edited in
 * Admin → Site → Error pages (seeded from here); app/error.tsx and global-error.tsx, which run
 * outside the site layout, read these directly. The "Worked with" heading seeds /admin/settings.
 */
const SYSTEM_COPY_REFERENCE = "If it keeps happening, quote reference {digest} when you contact us.";

export const SYSTEM_COPY = {
  clientStripTitle: "Worked with",
  testimonialLabel: "Client testimonial",
  notFound: {
    kicker: "404",
    titleLines: ["This page", "is not here."],
    lead: "It may have moved, or the link has a typo. These are a good place to start.",
    home: "Back home",
    linksLabel: "Suggested pages",
    metaTitle: "Page not found",
    links: [
      ["Services", "/services"],
      ["Work", "/work"],
      ["Insights", "/insights"],
      ["Contact", "/contact"],
    ],
  },
  error: {
    kicker: "500",
    title: "Something went wrong on our side.",
    lead: "The page could not load. Try again in a moment.",
    /** `{digest}`: the error's reference code. Added after the lead (with a space) when there is one. */
    referenceText: SYSTEM_COPY_REFERENCE,
    reference: (digest: string) => ` ${SYSTEM_COPY_REFERENCE.replace("{digest}", digest)}`,
    retry: "Try again",
    home: "Back home",
    contact: "Contact",
  },
  /** What the public 500 page shows before it reads the edited copy (or without it). */
  siteError: {
    kicker: "Error",
    lines: ["Something", "went wrong."],
    lead: "We could not load this page. Try again in a moment, or head back home.",
    retry: "Try again",
    home: "Back home",
  },
  globalError: {
    documentTitle: "Something went wrong · shakilxvs",
    lead: "Please try again in a moment.",
    reference: (digest: string) => ` Reference: ${digest}.`,
  },
} as const;
