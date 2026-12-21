import { z } from "zod";
import { BUDGETS, PROJECT_TYPES, SCOPES, TIMELINES } from "./options";

const typeValues = PROJECT_TYPES.map((t) => t.value) as [string, ...string[]];
const timelineValues = TIMELINES.map((t) => t.value) as [string, ...string[]];

/** Server-side schema for the project brief (contact form). */
export const briefSchema = z.object({
  type: z.enum(typeValues, { error: "Pick the closest option, or Not sure yet." }),
  scope: z.array(z.enum(SCOPES)).max(SCOPES.length).default([]),
  budget: z.enum(BUDGETS, { error: "Pick a budget range, or Not sure yet." }),
  timeline: z.enum(timelineValues, { error: "Pick when you would like to start." }),
  deadline: z.string().trim().max(60).optional().default(""),
  name: z.string().trim().min(1, { error: "Add your name." }).max(120),
  email: z.email({ error: "Add a valid email so we can reply." }).max(200),
  company: z.string().trim().max(160).optional().default(""),
  message: z.string().trim().max(4000, { error: "Keep the message under 4,000 characters." }).optional().default(""),
  consent: z.literal("on", { error: "Please agree to the privacy notice." }),
});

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
