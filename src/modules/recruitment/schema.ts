import { z } from "zod";
import { DEPARTMENTS } from "./content";

const departmentSlugs = DEPARTMENTS.map((d) => d.slug) as [string, ...string[]];

/** http(s) link with a real host. The general application takes a CV link; role applications upload the file privately. */
const httpUrl = (error: string) => z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error }).max(500, { error });

/** Server-side schema for the general application (Careers page). */
export const generalApplicationSchema = z.object({
  name: z.string().trim().min(1, { error: "Add your name." }).max(120),
  email: z.email({ error: "Add a valid email so we can reply." }).max(200),
  discipline: z.union([z.literal(""), z.enum(departmentSlugs)], { error: "Pick a discipline from the list." }).default(""),
  cvUrl: httpUrl("Add a link to your CV, starting with https://."),
  portfolioUrl: z.union([z.literal(""), httpUrl("Use a full link, starting with https://.")]).default(""),
  note: z.string().trim().max(4000, { error: "Keep the note under 4,000 characters." }).default(""),
  consent: z.literal("on", { error: "Please agree so we can keep your application." }),
});

export type GeneralApplication = z.infer<typeof generalApplicationSchema>;

/** Reads the general-application fields from FormData. */
export function applicationFromFormData(fd: FormData) {
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  return {
    name: s("name"),
    email: s("email"),
    discipline: s("discipline"),
    cvUrl: s("cvUrl"),
    portfolioUrl: s("portfolioUrl"),
    note: s("note"),
    consent: s("consent"),
  };
}
