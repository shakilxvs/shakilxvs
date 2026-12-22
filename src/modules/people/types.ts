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
  socials: { label: string; href: string }[];
  isFounder?: boolean;
  /** Labelled placeholder slot shown only while `showPlaceholders` is on. Has no profile page. */
  placeholder?: boolean;
  /** Former member whose profile page stays up, marked as alumni. Never listed. */
  alumni?: boolean;
  order: number;
};

export type Discipline = { slug: string; name: string };

export type DisciplineCount = Discipline & { count: number };
