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
  /** Case-study overview: rich text (document JSON) or legacy markdown. "" = none. */
  body: string;
  stack: string[];
  tags: string[];
  /** Full-page screenshot of the live site. */
  image: ProjectImage;
  liveUrl: string | null;
  /** Our / my role on the project. Empty = not stated. */
  role: string;
  /** The problem: rich text or legacy markdown. "" = none. */
  challenges: string;
  /** What was built: rich text or legacy markdown. "" = none. */
  solutions: string;
  /** More screenshots after the cover `image`, in order. May be empty. */
  gallery: ProjectImage[];
  /** Public repository (https). */
  repoUrl: string | null;
  /** Where the project stands (concept, in progress, live…). Null = not stated. */
  projectState: ProjectState | null;
  /** Related service slugs besides `practice`, in order. Unknown slugs are the renderer's to skip. */
  relatedServices: string[];
  featured: boolean;
  /** Tag wording for a project without a client; empty = "Studio build". See studioTagOf(). */
  studioTag: string;
  /** Off: no tag, even without a client. */
  showStudioTag: boolean;
  order: number;
  /** Copy written for the rebuild and not yet approved by the owner. */
  draft?: boolean;
  /** Own search fields (admin); empty = title and summary. */
  seo?: SeoFields | null;
};

/**
 * Seed entries write the long texts as paragraph lists, and may leave out the fields added in
 * 0019 (E5) and 0031; `withProjectDefaults` fills them and joins the paragraphs into markdown.
 */
type Optional = "role" | "gallery" | "repoUrl" | "projectState" | "relatedServices" | "studioTag" | "showStudioTag";
export type ProjectSeed = Omit<Project, "body" | "challenges" | "solutions" | Optional> & {
  body: string[];
  challenges?: string[];
  solutions?: string[];
} & Partial<Pick<Project, Optional>>;

const paragraphs = (list: readonly string[] | undefined) => (list ?? []).join("\n\n");

/**
 * A case-study long text as stored now (rich text or markdown). Cached entries from before the
 * switch hold paragraph lists, and ones from before 0019 lack the field.
 */
export function longText(value: string | readonly string[] | null | undefined): string {
  return Array.isArray(value) ? paragraphs(value) : typeof value === "string" ? value : "";
}

export function withProjectDefaults(p: ProjectSeed): Project {
  return {
    role: "",
    gallery: [],
    repoUrl: null,
    projectState: null,
    relatedServices: [],
    studioTag: "",
    showStudioTag: true,
    ...p,
    body: paragraphs(p.body),
    challenges: paragraphs(p.challenges),
    solutions: paragraphs(p.solutions),
  };
}

/** What a project without a client is tagged when its tag text is empty. */
export const DEFAULT_STUDIO_TAG = "Studio build";

/**
 * The neutral tag on a card and a case study: only for a project with no client, unless the
 * owner hid it. Entries cached before 0031 have neither field and read as the defaults.
 */
export function studioTagOf(p: Pick<Project, "client"> & Partial<Pick<Project, "studioTag" | "showStudioTag">>): string | null {
  if (p.client.trim() || p.showStudioTag === false) return null;
  return p.studioTag?.trim() || DEFAULT_STUDIO_TAG;
}
