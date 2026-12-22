/**
 * Team directory seed. Only the founder is real. The five others are sample people (`sample: true`):
 * generic stand-ins with stock portraits, listed like anyone else, marked Sample, and shown only
 * while Settings → "Show sample content" is on. No credentials, employers or figures are claimed.
 * Replace or remove them in Admin → Team.
 */
import { SITE } from "@/lib/site";
import { SAMPLE_PORTRAITS, sampleImage } from "@/modules/media/samples";
import type { Discipline, Person } from "./types";

/** Disciplines used by the Team filter, in display order. */
export const DISCIPLINES: Discipline[] = [
  { slug: "engineering", name: "Engineering" },
  { slug: "design", name: "Design" },
  { slug: "ai-automation", name: "AI & Automation" },
  { slug: "growth", name: "Growth" },
  { slug: "creative", name: "Creative" },
  { slug: "operations", name: "Operations" },
];

type SampleSpec = Pick<Person, "handle" | "name" | "role" | "discipline" | "bio" | "focus" | "order"> & { photo: Person["photo"] };

const sample = (p: SampleSpec): Person => ({ ...p, location: "Remote", bioIsDraft: false, socials: [], sample: true });

/** The five sample members. Handles are stable: the insert-missing seed keys on them. */
export const SAMPLE_PEOPLE: Person[] = [
  sample({
    handle: "hannah-brooks",
    name: "Hannah Brooks",
    role: "Design lead",
    discipline: "design",
    bio: "Leads design on client projects, from the first sketches to the screens we ship.",
    focus: ["Product design", "Design systems"],
    photo: sampleImage(SAMPLE_PORTRAITS.designLead),
    order: 1,
  }),
  sample({
    handle: "daniel-okafor",
    name: "Daniel Okafor",
    role: "Full-stack engineer",
    discipline: "engineering",
    bio: "Builds web apps end to end, from the database to the interface.",
    focus: ["Web apps", "APIs"],
    photo: sampleImage(SAMPLE_PORTRAITS.engineer),
    order: 2,
  }),
  sample({
    handle: "samuel-mensah",
    name: "Samuel Mensah",
    role: "Growth marketer",
    discipline: "growth",
    bio: "Plans and runs search, social and email campaigns for client launches.",
    focus: ["SEO", "Email"],
    photo: sampleImage(SAMPLE_PORTRAITS.growth),
    order: 3,
  }),
  sample({
    handle: "mei-lin-tan",
    name: "Mei Lin Tan",
    role: "Project manager",
    discipline: "operations",
    bio: "Keeps projects on track: scope, timelines and the weekly client update.",
    focus: ["Planning", "Client updates"],
    photo: sampleImage(SAMPLE_PORTRAITS.projectManager),
    order: 4,
  }),
  sample({
    handle: "marco-ferri",
    name: "Marco Ferri",
    role: "QA engineer",
    discipline: "engineering",
    bio: "Tests every release before it ships, by hand and with automated checks.",
    focus: ["Testing", "Release checks"],
    photo: sampleImage(SAMPLE_PORTRAITS.qa),
    order: 5,
  }),
];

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
  ...SAMPLE_PEOPLE,
];
