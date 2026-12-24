export * from "./auth";
export * from "./public";
export * from "./content";
export * from "./site";
// Domain-owned tables (kept next to their module). Relative path: drizzle-kit doesn't read tsconfig aliases.
export * from "../../../modules/email/schema";
export * from "../../../modules/payments/schema";
export * from "../../../modules/shop/schema";
export * from "../../../modules/recruitment/db-schema";
export * from "../../../modules/people/db-schema";
export * from "../../../modules/assistant/schema";
export * from "../../../modules/portfolio/db-schema";
export * from "../../../modules/reviews/db-schema";
export * from "../../../modules/contacts/db-schema";
