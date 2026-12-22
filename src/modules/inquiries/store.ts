import "server-only";
import type { Db } from "@/lib/db";
import { inquiries } from "@/lib/db/schema";
import type { Brief } from "./schema";

/** The `inquiries` row for a validated contact brief. Pure, so it is easy to test. */
export function briefToInquiry(data: Brief, ref: string): typeof inquiries.$inferInsert {
  return {
    ref,
    // Every contact-form brief is a project brief; the kind of project goes in details.
    type: "project",
    source: "form",
    name: data.name,
    email: data.email,
    company: data.company ?? "",
    message: data.message ?? "",
    details: {
      projectType: data.type,
      scope: data.scope,
      budget: data.budget,
      timeline: data.timeline,
      deadline: data.deadline ?? "",
      consent: data.consent === "on",
    },
  };
}

/** Saves a contact brief to the inbox (`/admin/inquiries`). Returns the new row id. */
export async function storeInquiry(db: Db, data: Brief, ref: string): Promise<string> {
  const [row] = await db.insert(inquiries).values(briefToInquiry(data, ref)).returning({ id: inquiries.id });
  return row.id;
}
