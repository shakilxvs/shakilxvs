import Link from "next/link";
import { CldImage } from "@/components/ui/cld-image";
import { StackStrip } from "@/components/tech/stack-strip";
import { isConcept } from "@/modules/projects/concepts";
import type { Project } from "@/modules/projects";
import { studioTagOf } from "@/modules/projects/types";
import { practiceName } from "@/modules/services";
import s from "./work-card.module.css";

type Props = {
  project: Project;
  /** Heading level of the title inside the card. */
  as?: "h2" | "h3";
  /** Above the fold: load eagerly (only the first card of a listing). */
  priority?: boolean;
  /** Show up to four technologies from the project's stack. */
  stack?: boolean;
  /** Cards in its row when the list is short (see `workGridClass`): 1 runs the card wide. */
  perRow?: 1 | 2 | 3;
};

/** The live site's bare host for the frame's address pill, e.g. `waypointdentistry.com`. */
export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Extra class for a `.wg` list of `n` work cards, so a short list fills its row (two halves, or one wide card). */
export function workGridClass(n: number): string {
  return n === 1 ? s.one : n === 2 ? s.two : "";
}

/** Cards in a row for a list of `n` work cards (pass to each card's `perRow`). */
export const perRowOf = (n: number): 1 | 2 | 3 => (n === 1 ? 1 : n === 2 ? 2 : 3);

const SIZES = {
  1: "(max-width: 760px) 78vw, (max-width: 1000px) 52vw, 720px",
  2: "(max-width: 760px) 78vw, (max-width: 1000px) 42vw, 640px",
  3: "(max-width: 760px) 78vw, (max-width: 1000px) 42vw, 360px",
} as const;

/**
 * Case-study card: the live site's screenshot in a browser frame, set on a dotted plate.
 * The screenshot sits in its own 3:2 box under the frame's bar, so it fills the frame
 * edge to edge at every width instead of being pushed down and cropped by the bar. 3:2 rather than
 * the plate's old 4:3: a desktop screenshot (about 16:9) cropped to 4:3 loses a quarter of its
 * width, enough to cut a left-aligned or a centred headline.
 */
export function WorkCard({ project, as: H = "h3", priority = false, stack = true, perRow = 3 }: Props) {
  const host = hostOf(project.liveUrl);
  // A client site's screenshot is cropped from its top-left corner, where the logo and headline sit
  // (at 3:2 a centred headline still fits); a studio exploration's cover is a photo, cropped from
  // the top centre.
  const screenshot = !isConcept(project);
  const studio = studioTagOf(project);
  return (
    <Link href={`/work/${project.slug}`} className={perRow === 1 ? `wk ${s.wide}` : "wk"}>
      <div className="wt">
        <div className="fr wkf">
          <div className="bar" aria-hidden="true">
            <span className="dot" />
            <span className="dot" />
            <span className="dot" />
            <span className={host ? "url" : `url ${s.ghost}`}>{host ?? "\u00a0"}</span>
          </div>
          <div className={`wki ${s.thumb}`}>
            <CldImage
              path={project.image.path}
              crop={screenshot ? "e_trim:12/c_fill,g_north_west,ar_3:2" : "e_trim:12/c_fill,g_north,ar_3:2"}
              alt={project.image.alt}
              width={960}
              height={640}
              sizes={SIZES[perRow]}
              priority={priority}
              className={screenshot ? s.shot : undefined}
            />
          </div>
        </div>
      </div>
      <div className="wm">
        <span className="tags">
          <span className="tag">{practiceName(project.practice)}</span>
          {project.industry ? <span className="tag">{project.industry}</span> : null}
          {studio ? <span className="tag tq">{studio}</span> : null}
        </span>
        <H className={`h3 wkt ${s.title}`}>{project.title}</H>
        {stack && project.stack.length ? <StackStrip items={project.stack.slice(0, 4)} size="sm" label="Built with" /> : null}
      </div>
    </Link>
  );
}
