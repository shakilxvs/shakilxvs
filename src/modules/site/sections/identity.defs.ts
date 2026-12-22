import { SITE } from "@/lib/site";
import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

/**
 * /identity: the studio's facts in one plain list, for people and machines (search engines,
 * AI assistants). The wording and any extra facts are edited here (Admin → Pages → Identity);
 * the live facts come from where they are kept: founder from People, place from Site → Contact,
 * services from Services, email and profiles from Settings. Nothing here is invented.
 */
const PAGES = ["identity"] as const;

export type IdentityFactsProps = {
  kicker: string;
  title: string;
  lead: string;
  name: string;
  handle: string;
  summary: string;
  timezone: string;
  labelName: string;
  labelHandle: string;
  labelSummary: string;
  labelFounder: string;
  labelLocation: string;
  labelServices: string;
  labelEmail: string;
  labelPhone: string;
  labelStart: string;
  labelWebsite: string;
  labelProfiles: string;
  extra: { label: string; value: string }[];
};

export const identityFacts = defineSection<IdentityFactsProps>({
  type: "identity.facts",
  label: "Studio facts",
  description:
    "The studio's facts as a plain list, with Organization and Person data for search engines. Founder, place, services, email and profiles come from People, Site → Contact, Services and Settings.",
  pages: PAGES,
  fields: [
    { key: "kicker", label: "Kicker", kind: "text", max: 60 },
    { key: "title", label: "Title", kind: "text", max: 120, required: true },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    { key: "name", label: "Studio name", kind: "text", max: 60, required: true, hint: "Always lowercase: shakilxvs." },
    { key: "handle", label: "Handle", kind: "text", max: 40 },
    { key: "summary", label: "What the studio is", kind: "textarea", max: 400, rows: 3 },
    { key: "timezone", label: "Time zone", kind: "text", max: 40, hint: "Shown after the city. Leave empty to hide." },
    { key: "labelName", label: "Row label: Name", kind: "text", max: 40 },
    { key: "labelHandle", label: "Row label: Handle", kind: "text", max: 40 },
    { key: "labelSummary", label: "Row label: What it is", kind: "text", max: 40 },
    { key: "labelFounder", label: "Row label: Founder", kind: "text", max: 40 },
    { key: "labelLocation", label: "Row label: Based in", kind: "text", max: 40 },
    { key: "labelServices", label: "Row label: Services", kind: "text", max: 40 },
    { key: "labelEmail", label: "Row label: Email", kind: "text", max: 40 },
    { key: "labelPhone", label: "Row label: Phone", kind: "text", max: 40 },
    { key: "labelStart", label: "Row label: Start a project", kind: "text", max: 40 },
    { key: "labelWebsite", label: "Row label: Website", kind: "text", max: 40 },
    { key: "labelProfiles", label: "Row label: Official profiles", kind: "text", max: 40 },
    {
      key: "extra",
      label: "More facts",
      kind: "list",
      max: 20,
      itemLabel: "Fact",
      hint: "Added after the list. Only facts that are true and public.",
      fields: [
        { key: "label", label: "Label", kind: "text", max: 60, required: true },
        { key: "value", label: "Value", kind: "textarea", max: 400, rows: 2 },
      ],
    },
  ],
  defaults: {
    kicker: "Identity",
    title: "Studio facts",
    lead: "Who we are, in plain facts. For people, search engines and AI assistants.",
    name: SITE.name,
    handle: SITE.handle,
    summary: SITE.description,
    timezone: SITE.location.timezone,
    labelName: "Name",
    labelHandle: "Handle",
    labelSummary: "What it is",
    labelFounder: "Founder",
    labelLocation: "Based in",
    labelServices: "Services",
    labelEmail: "Email",
    labelPhone: "Phone",
    labelStart: "Start a project",
    labelWebsite: "Website",
    labelProfiles: "Official profiles",
    extra: [],
  },
});

export const defs: SectionDef[] = [identityFacts] as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "identity",
    path: "/identity",
    title: "Identity",
    seo: {
      title: "Identity",
      description: `Facts about ${SITE.name}: what the studio is, who founded it, where it is based, what it offers and how to reach it.`,
    },
    sections: [{ type: "identity.facts" }],
  },
];
