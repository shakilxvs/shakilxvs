import { pgSchema } from "drizzle-orm/pg-core";

/**
 * `work` schema: XVSTask data (businesses, tasks, categories, attachments, activity).
 * Tables arrive in Phase 9 with the import; the schema exists now so migrations own it.
 */
export const workSchema = pgSchema("work");
