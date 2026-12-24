import "server-only";
import type { Db } from "@/lib/db";
import { upsertContact } from "@/modules/contacts/store";
import { inquiries } from "@/lib/db/schema";
import type { ContactSubmission } from "./contact-schema";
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
  await upsertContact(db, { email: data.email, name: data.name, type: "general", source: "inquiry" });
  return row.id;
}

/** The `inquiries` row for a validated short contact form (general, partnership, support…). */
export function contactToInquiry(data: ContactSubmission, ref: string): typeof inquiries.$inferInsert {
  const extras = Object.fromEntries(Object.entries(data.extras).filter(([, v]) => v !== ""));
  return {
    ref,
    type: data.route.type,
    source: "form",
    name: data.name,
    email: data.email,
    company: data.company ?? "",
    message: data.message,
    details: { ...extras, consent: data.consent === "on" },
  };
}

/** Saves a short contact form to the inbox. Returns the new row id. */
export async function storeContact(db: Db, data: ContactSubmission, ref: string): Promise<string> {
  const [row] = await db.insert(inquiries).values(contactToInquiry(data, ref)).returning({ id: inquiries.id });
  // Support and general messages: "general", since we can't tell a client from anyone else here.
  await upsertContact(db, { email: data.email, name: data.name, type: "general", source: "contact" });
  return row.id;
}
