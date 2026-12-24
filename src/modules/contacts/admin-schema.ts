import { z } from "zod";
import { checkbox } from "@/modules/admin/form-data";
import { CONTACT_TYPES } from "./types";

/** Zod schemas for the /admin/contacts actions. Only these fields are ever read. */

const id = z.uuid({ error: "Unknown contact." });
const type = z.enum(CONTACT_TYPES, { error: "Pick General, Applicant or Client." });

export const contactUpdateSchema = z.object({
  id,
  name: z.string().trim().max(160, { error: "Keep it under 160 characters." }).default(""),
  phone: z.string().trim().max(40, { error: "Keep it under 40 characters." }).default(""),
  type,
  notes: z.string().trim().max(4000, { error: "Keep it under 4,000 characters." }).default(""),
  /** "Keep out of Klaviyo" (a switch: "on" when checked, absent when not). */
  klaviyoHold: checkbox,
});

/** Most contacts one bulk action or selection export touches. */
export const BULK_MAX = 500;

export const contactIdsSchema = z.array(id).min(1, { error: "Select at least one contact." }).max(BULK_MAX);

export const bulkSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("type"), ids: contactIdsSchema, type }),
  z.object({ intent: z.literal("delete"), ids: contactIdsSchema }),
  /** Clear the hold and sync them to Klaviyo now. */
  z.object({ intent: z.literal("send"), ids: contactIdsSchema }),
  /** Keep them out of Klaviyo (Admin only). */
  z.object({ intent: z.literal("hold"), ids: contactIdsSchema }),
]);

/** Rows per import call (the browser sends a big file in parts). */
export const IMPORT_CHUNK = 1000;

export const importRowsSchema = z.object({
  rows: z
    .array(
      z.object({
        email: z.string().trim().max(254),
        name: z.string().max(400).default(""),
        phone: z.string().max(100).default(""),
        type,
      }),
    )
    .min(1)
    .max(IMPORT_CHUNK),
  part: z.number().int().min(1).max(100),
  parts: z.number().int().min(1).max(100),
  /** "Keep these out of Klaviyo": new contacts from this import are held. */
  hold: z.boolean().default(false),
});

export const previewEmailsSchema = z.array(z.string().max(254)).max(60_000);

/** One "Sync all to Klaviyo" step: the cursor (last id done) and how many were done so far. */
export const klaviyoBatchSchema = z.object({ after: z.uuid().nullable(), done: z.number().int().min(0).max(10_000_000) });
