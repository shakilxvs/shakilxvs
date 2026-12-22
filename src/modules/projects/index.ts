/** projects module: case studies. Pages read through ./queries, never ./content. */
export * from "./queries";
export { CONCEPT_TAG, isConcept } from "./concepts";
export { longText, PROJECT_STATE_LABELS } from "./types";
export type { Project, ProjectImage, ProjectState } from "./types";
