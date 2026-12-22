/**
 * recruitment module: roles, departments and the general application.
 * Pages read through ./queries, never ./content. The server action lives in ./actions.
 * TODO(Phase 6): move roles to the `jobs` table and applications to `applications`.
 */
export * from "./queries";
export { APPLICATION_PIPELINE, HIRING_STEPS } from "./content";
export { generalApplicationSchema, applicationFromFormData, type GeneralApplication } from "./schema";
export type { Department, DepartmentCount, EmploymentType, HiringStep, Job, RemoteType } from "./types";
