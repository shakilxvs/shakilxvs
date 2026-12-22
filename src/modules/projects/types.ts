import type { ProjectState, SeoFields } from "@/lib/db/schema";

export type { ProjectState };

/** Labels for the project states (admin select, and for renderers). Keys match PROJECT_STATES. */
export const PROJECT_STATE_LABELS: Record<ProjectState, string> = {
  concept: "Concept",
  in_progress: "In progress",
  live: "Live",
  maintained: "Maintained",
  archived: "Archived",
};
export type ProjectImage = {
  /** Cloudinary path after `/image/upload/`, e.g. `v123/portfolio/media/x.png`. */
  path: string;
  alt: string;
  width: number;
  height: number;
};

export type Project = {
  slug: string;
  title: string;
  client: string;
  /** Practice slug (services module). */
  practice: string;
  industry: string;
  /** One line for cards and the meta description. */
  summary: string;
  /** Case-study overview paragraphs. May be empty. */
  body: string[];
  stack: string[];
  tags: string[];
  /** Full-page screenshot of the live site. */
  image: ProjectImage;
  liveUrl: string | null;
  /** Our / my role on the project. Empty = not stated. */
  role: string;
  /** The problem, as paragraphs. May be empty. */
  challenges: string[];
  /** What was built, as paragraphs. May be empty. */
  solutions: string[];
  /** More screenshots after the cover `image`, in order. May be empty. */
  gallery: ProjectImage[];
  /** Public repository (https). */
  repoUrl: string | null;
  /** Where the project stands (concept, in progress, live…). Null = not stated. */
  projectState: ProjectState | null;
  /** Related service slugs besides `practice`, in order. Unknown slugs are the renderer's to skip. */
  relatedServices: string[];
  featured: boolean;
  order: number;
  /** Copy written for the rebuild and not yet approved by the owner. */
  draft?: boolean;
  /** Own search fields (admin); empty = title and summary. */
  seo?: SeoFields | null;
};

/** Fields added in 0019 (E5). Seed entries may leave them out; `withProjectDefaults` fills them. */
export type ProjectSeed = Omit<Project, "role" | "challenges" | "solutions" | "gallery" | "repoUrl" | "projectState" | "relatedServices"> &
  Partial<Pick<Project, "role" | "challenges" | "solutions" | "gallery" | "repoUrl" | "projectState" | "relatedServices">>;

export function withProjectDefaults(p: ProjectSeed): Project {
  return { role: "", challenges: [], solutions: [], gallery: [], repoUrl: null, projectState: null, relatedServices: [], ...p };
}
