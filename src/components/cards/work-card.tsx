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

/** Case-study card: the live site's screenshot, cropped to the top, on the practice pastel. */
export function WorkCard({ project, as: H = "h3", priority = false }: Props) {
  return (
    <Link href={`/work/${project.slug}`} className="wk">
      <div className="wt pastel lift" style={pastel(practicePastel(project.practice))}>
        <div className="fr" style={{ width: "100%", aspectRatio: "4 / 3", padding: 0 }}>
          <div className="bar" aria-hidden="true">
            <span className="dot" />
            <span className="dot" />
            <span className="dot" />
          </div>
          <CldImage
            path={project.image.path}
            crop="c_fill,g_north,ar_4:3"
            alt={project.image.alt}
            width={960}
            height={720}
            sizes="(max-width: 760px) 82vw, (max-width: 1000px) 45vw, 380px"
            priority={priority}
            style={{ width: "100%", height: "auto", display: "block" }}
          />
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
