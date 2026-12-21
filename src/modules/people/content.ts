/**
 * Team directory. Shaped like the future `team_members` table (Phase 6 adds invites and
 * approvals); pages read it through ./queries only. Only the founder is real today. The other
 * entries are labelled "[Team member]" slots from the prototype: they render only while
 * `showPlaceholders` is on and never get a profile page.
 */
import { SITE } from "@/lib/site";
import type { Discipline, Person } from "./types";

/** Disciplines used by the Team filter, in display order. */
export const DISCIPLINES: Discipline[] = [
  { slug: "engineering", name: "Engineering" },
  { slug: "design", name: "Design" },
  { slug: "ai-automation", name: "AI & Automation" },
  { slug: "growth", name: "Growth" },
  { slug: "creative", name: "Creative" },
];

const slot = (n: number, discipline: string): Person => ({
  handle: `placeholder-${n}`,
  name: "[Team member]",
  role: "[Role]",
  discipline,
  location: "[City], remote",
  bio: "[placeholder]",
  bioIsDraft: true,
  focus: [],
  socials: [],
  placeholder: true,
  order: n,
});

export const PEOPLE: Person[] = [
  {
    handle: SITE.founder.handle,
    name: SITE.founder.name,
    role: "Founder",
    discipline: "engineering",
    location: "Dhaka, Bangladesh",
    bio: "Shakil founded shakilxvs to build software, stores and brands for small teams, and to stay with them after launch.",
    bioIsDraft: true,
    focus: ["Product engineering", "Commerce", "Websites"],
    focusIsDraft: true,
    photo: {
      path: "v1788048405/log/profile/nyf7xnlnvragv3p2gpqi.jpg",
      width: 1367,
      height: 1824,
      alt: "Shakil Ahmed",
    },
    socials: SITE.socials.map((s) => ({ label: s.label, href: s.href })),
    isFounder: true,
    order: 0,
  },
  slot(1, "engineering"),
  slot(2, "engineering"),
  slot(3, "design"),
  slot(4, "ai-automation"),
  slot(5, "growth"),
  slot(6, "creative"),
];
