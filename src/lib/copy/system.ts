/**
 * Default copy for system pages and built-in sections, in one place (D-022: public copy is
 * never scattered through components). On the public site the 404/500 text is edited in
 * Admin → Site → Error pages (seeded from here); app/error.tsx and global-error.tsx, which run
 * outside the site layout, read these directly. The "Worked with" heading seeds /admin/settings.
 */
export const SYSTEM_COPY = {
  clientStripTitle: "Worked with",
  /** Shown beside the heading while any mark on the wall is a sample. */
  clientStripSampleNote: "Sample marks",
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
    reference: (digest: string) => ` If it keeps happening, quote reference ${digest} when you contact us.`,
    retry: "Try again",
    home: "Back home",
    contact: "Contact",
  },
  globalError: {
    documentTitle: "Something went wrong · shakilxvs",
    lead: "Please try again in a moment.",
    reference: (digest: string) => ` Reference: ${digest}.`,
  },
} as const;
