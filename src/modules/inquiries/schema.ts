import { z } from "zod";
import { t } from "@/modules/site/strings";
import { BUDGETS, PROJECT_TYPES, SCOPES, TIMELINES } from "./options";

const typeValues = PROJECT_TYPES.map((x) => x.value) as [string, ...string[]];
const timelineValues = TIMELINES.map((x) => x.value) as [string, ...string[]];

/** Server-side schema for the project brief (contact form); messages from `s` (Admin → Texts). */
export function makeBriefSchema(s: Partial<Record<string, string>> = {}) {
  return z.object({
    type: z.enum(typeValues, { error: t(s, "form.contact.err.type") }),
    scope: z.array(z.enum(SCOPES)).max(SCOPES.length).default([]),
    budget: z.enum(BUDGETS, { error: t(s, "form.contact.err.budget") }),
    timeline: z.enum(timelineValues, { error: t(s, "form.contact.err.timeline") }),
    deadline: z.string().trim().max(60).optional().default(""),
    name: z.string().trim().min(1, { error: t(s, "form.contact.err.name") }).max(120),
    email: z.email({ error: t(s, "form.contact.err.email") }).max(200),
    company: z.string().trim().max(160).optional().default(""),
    message: z.string().trim().max(4000, { error: t(s, "form.contact.err.message_long") }).optional().default(""),
    consent: z.literal("on", { error: t(s, "form.contact.err.consent") }),
  });
}

/** The brief schema with the default messages. */
export const briefSchema = makeBriefSchema();

export type Brief = z.infer<typeof briefSchema>;

/** Reads the brief fields from FormData (scope is repeated). */
export function briefFromFormData(fd: FormData) {
  return {
    type: fd.get("type") ?? "",
    scope: fd.getAll("scope").map(String),
    budget: fd.get("budget") ?? "",
    timeline: fd.get("timeline") ?? "",
    deadline: fd.get("deadline") ?? "",
    name: fd.get("name") ?? "",
    email: String(fd.get("email") ?? "").trim(),
    company: fd.get("company") ?? "",
    message: fd.get("message") ?? "",
    consent: fd.get("consent") ?? "",
  };
}
