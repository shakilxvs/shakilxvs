import { z } from "zod";
import type { Brief } from "@/modules/inquiries/schema";

/**
 * A project lead collected inside the widget: name, email, a short brief and consent.
 * It becomes a normal inbox inquiry (`source: "assistant"`), so the owner handles it like any
 * brief, and the same emails go out.
 */
export const leadSchema = z.object({
  name: z.string().trim().min(1, { error: "Add your name." }).max(120),
  email: z.email({ error: "Add a valid email so we can reply." }).max(200),
  brief: z
    .string()
    .trim()
    .min(10, { error: "A sentence or two about the project, please." })
    .max(2000, { error: "Keep it under 2,000 characters." }),
  consent: z.literal("on", { error: "Please agree to the privacy notice." }),
  sessionId: z.uuid().optional().or(z.literal("").transform(() => undefined)),
});

export type Lead = z.infer<typeof leadSchema>;

export function leadFromFormData(fd: FormData) {
  return {
    name: fd.get("name") ?? "",
    email: String(fd.get("email") ?? "").trim(),
    brief: fd.get("brief") ?? "",
    consent: fd.get("consent") ?? "",
    sessionId: fd.get("sessionId") ?? "",
  };
}

/** The lead as a contact brief, so storage and emails reuse the inquiries module unchanged. */
export function leadToBrief(lead: Lead): Brief {
  return {
    type: "unsure",
    scope: [],
    budget: "Not sure yet",
    timeline: "Just exploring",
    deadline: "",
    name: lead.name,
    email: lead.email,
    company: "",
    message: lead.brief,
    consent: "on",
  };
}
