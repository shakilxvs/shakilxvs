/**
 * Studio facts used across pages, metadata, JSON-LD and llms.txt.
 * Only verified facts live here. Everything the owner still has to confirm is marked.
 */
export const SITE = {
  name: "shakilxvs",
  handle: "@shakilxvs",
  tagline: "A product and technology studio.",
  description:
    "shakilxvs is a product and technology studio. We design, build and grow software, commerce and digital brands. Founded by Shakil Ahmed.",
  email: "hey@shakilxvs.com",
  location: { city: "Dhaka", country: "Bangladesh", countryCode: "BD", timezone: "UTC+6" },
  founder: {
    name: "Shakil Ahmed",
    handle: "shakil",
    role: "Founder",
  },
  /** Public profiles, as listed on the legacy site's contact settings. */
  socials: [
    { label: "GitHub", href: "https://github.com/shakilxvs" },
    { label: "Instagram", href: "https://instagram.com/shakilxvs" },
    { label: "LinkedIn", href: "https://linkedin.com/in/shakilxvs" },
    { label: "X", href: "https://x.com/shakilxvs" },
    { label: "Facebook", href: "https://facebook.com/shakilxvso" },
  ],
} as const;

export type Social = (typeof SITE.socials)[number];
