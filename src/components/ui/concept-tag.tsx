import { CONCEPT_TAG } from "@/modules/projects/concepts";

/**
 * Marks a studio concept so it never reads as client work. Outlined, unlike the filled
 * category tags beside it. Shown whenever the project has the "Concept" tag.
 */
export function ConceptTag() {
  return (
    <span className="tag" title="A studio concept, not a client project" style={{ background: "transparent", boxShadow: "inset 0 0 0 1.5px currentColor" }}>
      {CONCEPT_TAG}
    </span>
  );
}
