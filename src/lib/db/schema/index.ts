export * from "./auth";
export * from "./public";
export * from "./work";
export * from "./content";
// Domain-owned tables (kept next to their module). Relative path: drizzle-kit doesn't read tsconfig aliases.
export * from "../../../modules/email/schema";
export * from "../../../modules/payments/schema";
export * from "../../../modules/shop/schema";
export * from "../../../modules/recruitment/db-schema";
export * from "../../../modules/people/db-schema";
export * from "../../../modules/work/schema";
export * from "../../../modules/assistant/schema";
