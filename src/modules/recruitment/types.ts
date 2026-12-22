import type { SeoFields } from "@/lib/db/schema";
/** Work arrangement for a role. */
export type RemoteType = "remote" | "hybrid" | "onsite";

/** schema.org JobPosting employmentType values. */
export type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACTOR" | "TEMPORARY" | "INTERN";

export type Department = { slug: string; name: string };

export type DepartmentCount = Department & { count: number };

export type HiringStep = { title: string; text: string };

/** One open role. Shaped like the future `jobs` table (Phase 6). */
export type Job = {
  slug: string;
  title: string;
  /** Department slug (see DEPARTMENTS). */
  department: string;
  /** Human location, e.g. "Remote" or "Dhaka, Bangladesh". */
  location: string;
  remote: RemoteType;
  employmentType: EmploymentType;
  summary: string;
  /** Longer description after the intro: rich text (document JSON) or legacy markdown. Optional in the seed. */
  description?: string;
  responsibilities: string[];
  requirements: string[];
  niceToHave: string[];
  /** What the studio provides. Optional in the seed; empty hides the section. */
  offer?: string[];
  process: HiringStep[];
  /** Verified pay band. Never invent one: leave it out until the owner sets it. */
  pay?: string;
  /** ISO date. */
  postedAt: string;
  validThrough?: string;
  /** Fictional sample listing: seeded as a draft; once the owner publishes it, shown while sample content is on, never indexed. */
  sample?: boolean;
  /** Own search fields (admin); empty = the built-in title and description. */
  seo?: SeoFields | null;
};
