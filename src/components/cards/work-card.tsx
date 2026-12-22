import Link from "next/link";
import { CldImage } from "@/components/ui/cld-image";
import { ConceptTag } from "@/components/ui/concept-tag";
import { ArrowCircle } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import type { Project } from "@/modules/projects";
import { isConcept } from "@/modules/projects/concepts";
import { practiceName, practicePastel } from "@/modules/services";

type Props = {
  project: Project;
  /** Heading level of the title inside the card. */
  as?: "h2" | "h3";
  /** Above the fold: load eagerly (only the first card of a listing). */
  priority?: boolean;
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

/**
 * Case-study card: the live site's screenshot in a browser frame, on the practice pastel.
 * The screenshot sits in its own 4:3 box under the frame's bar, so it fills the frame
 * edge to edge at every width instead of being pushed down and cropped by the bar.
 */
export function WorkCard({ project, as: H = "h3", priority = false }: Props) {
  const host = hostOf(project.liveUrl);
  return (
    <Link href={`/work/${project.slug}`} className="wk">
      <div className="wt pastel lift" style={pastel(practicePastel(project.practice))}>
        <div className="fr wkf">
          <div className="bar" aria-hidden="true">
            <span className="dot" />
            <span className="dot" />
            <span className="dot" />
            {host ? <span className="url">{host}</span> : null}
          </div>
          <div className="wki">
            <CldImage
              path={project.image.path}
              crop="e_trim:12/c_fill,g_north,ar_4:3"
              alt={project.image.alt}
              width={960}
              height={720}
              sizes="(max-width: 760px) 78vw, (max-width: 1000px) 42vw, 360px"
              priority={priority}
            />
          </div>
        </div>
      </div>
      <div className="wm">
        <span>
          <span className="tags" style={{ marginBottom: 12 }}>
            {isConcept(project) ? <ConceptTag /> : null}
            <span className="tag">{practiceName(project.practice)}</span>
            <span className="tag">{project.industry}</span>
          </span>
          <H className="h3" style={{ display: "block" }}>
            {project.title}
          </H>
        </span>
        <ArrowCircle />
      </div>
    </Link>
  );
}
