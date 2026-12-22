/**
 * Public copy for system pages and built-in sections, in one place (D-022: public copy is
 * never scattered through components). The site CMS (Phase 5c, microcopy strings) moves these
 * into the database; until then, edit them here. Seed values for DB-backed fields also come
 * from here (e.g. the "Worked with" heading, editable in /admin/settings).
 */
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
