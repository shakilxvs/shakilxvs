import type { LinkValue } from "../fields";
import { stackOf } from "@/modules/tech/fields";
import { heroArtFields, type HeroArtProps } from "./hero-art.defs";
import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

/** Contact page: the headline, the brief form (its own microcopy lives in Strings) and the side panel. */
export type ContactMainProps = {
  lines: string[];
  lead: string;
  asideLabel: string;
  emailTitle: string;
  emailText: string;
  routesLabel: string;
  routes: LinkValue[];
  location: string;
} & HeroArtProps;

export const contactMain = defineSection<ContactMainProps>({
  type: "contact.main",
  label: "Contact form and details",
  description: "Headline, intro, the drawing, the project brief form, the email card and the other routes.",
  pages: ["contact"],
  fields: [
    { key: "lines", label: "Headline lines", kind: "lines", max: 4, hint: "One line per row." },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    ...heroArtFields(),
    { key: "emailTitle", label: "Email card heading", kind: "text", max: 80 },
    { key: "emailText", label: "Email card text", kind: "textarea", max: 200, rows: 2 },
    {
      key: "routes",
      label: "Other routes",
      kind: "list",
      max: 6,
      itemLabel: "Link",
      fields: [
        { key: "label", label: "Label", kind: "text", max: 60 },
        { key: "href", label: "Link", kind: "url", required: true },
      ],
    },
    { key: "location", label: "Location line", kind: "text", max: 120 },
    { key: "asideLabel", label: "Side panel name (screen readers)", kind: "text", max: 80 },
    { key: "routesLabel", label: "Routes list name (screen readers)", kind: "text", max: 80 },
  ],
  defaults: {
    lines: ["Tell us what", "you're building."],
    lead: "Five short steps. We reply with clear next steps.",
    asideLabel: "Other ways to reach us",
    emailTitle: "Prefer email?",
    emailText: "Write to us directly. Same reply, same people.",
    routesLabel: "Other routes",
    routes: [
      { label: "Looking for a job", href: "/careers" },
      { label: "Pay an invoice", href: "/pay" },
      { label: "Client login", href: "/portal" },
    ],
    location: "Dhaka, UTC+6. Remote-first.",
    art: "brief",
    artStack: stackOf("whatsapp", "zoom"),
  },
});

export const defs: SectionDef[] = [contactMain] as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "contact",
    path: "/contact",
    title: "Contact",
    seo: { title: "Start a project", description: "Tell us what you're building. Five short steps, then we reply with clear next steps." },
    sections: [{ type: "contact.main" }, { type: "social_presence" }],
  },
];
