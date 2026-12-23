import "server-only";
import type { Db } from "@/lib/db";
import { upsertContact } from "@/modules/contacts/store";
import { inquiries } from "@/lib/db/schema";
import { briefToInquiry } from "@/modules/inquiries/store";
import { leadToBrief, type Lead } from "./lead";

/** Saves a widget lead to the inbox as an assistant-sourced project inquiry. Returns the row id. */
export async function storeLead(db: Db, lead: Lead, ref: string): Promise<string> {
  const row = briefToInquiry(leadToBrief(lead), ref);
  const [saved] = await db
    .insert(inquiries)
    .values({ ...row, source: "assistant", details: { ...row.details, via: "assistant" } })
    .returning({ id: inquiries.id });
  await upsertContact(db, { email: row.email, name: row.name, type: "general", source: "assistant" });
  return saved.id;
}
