import type { ExperienceEntry, ProfileProject } from "@/lib/db/schema";

export type Person = {
  /** URL handle: /team/<handle>. */
  handle: string;
  name: string;
  role: string;
  /** Discipline slug, for the Team filter (see DISCIPLINES). */
  discipline: string;
  location: string;
  /** Short bio. `bioIsDraft` marks copy the owner still has to approve. */
  bio: string;
  bioIsDraft: boolean;
  focus: string[];
  /** Focus areas still to be confirmed by the person. */
  focusIsDraft?: boolean;
  photo?: { path: string; width: number; height: number; alt: string };
  /** Skills, technologies (registry keys), experience and projects. Empty when not filled in. */
  skills?: string[];
  technologies?: string[];
  experience?: ExperienceEntry[];
  projects?: ProfileProject[];
  socials: { label: string; href: string }[];
  isFounder?: boolean;
  /** Sample person: listed and with a profile page like anyone else, marked Sample, never indexed. */
  sample?: boolean;
  /** Former member whose profile page stays up, marked as alumni. Never listed. */
  alumni?: boolean;
  order: number;
};

export type Discipline = { slug: string; name: string };

export type DisciplineCount = Discipline & { count: number };
