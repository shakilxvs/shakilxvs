import { defineSection, type SectionDef } from "./types";

/**
 * "Social presence": the studio's official profiles. A library block (any page). The links are not
 * stored here: they come from Admin → Settings → Social links (getSocialProfiles), so one edit
 * updates this block, the footer, the email footer and the JSON-LD `sameAs` together.
 */
export type SocialPresenceProps = { title: string; lead: string; layout: string };

export const socialPresence = defineSection<SocialPresenceProps>({
  type: "social_presence",
  label: "Social presence",
  description: "The studio's social and professional profiles. Edit the links in Settings → Social links.",
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 80 },
    { key: "lead", label: "Line under it", kind: "textarea", max: 240, rows: 2 },
    {
      key: "layout",
      label: "Layout",
      kind: "select",
      options: [
        { value: "grid", label: "Cards" },
        { value: "list", label: "List" },
      ],
    },
  ],
  defaults: {
    title: "Find us elsewhere",
    lead: "Work in progress, notes and news from the studio.",
    layout: "grid",
  },
});

export const defs: SectionDef[] = [socialPresence] as SectionDef[];
