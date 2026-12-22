import { z } from "zod";
import { t } from "@/modules/site/strings";
import { DEPARTMENTS } from "./content";

const departmentSlugs = DEPARTMENTS.map((d) => d.slug) as [string, ...string[]];

/** http(s) link with a real host. The general application takes a CV link; role applications upload the file privately. */
const httpUrl = (error: string) => z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error }).max(500, { error });

/** Server-side schema for the general application (Careers page); messages from `s` (Admin → Texts). */
export function makeGeneralApplicationSchema(s: Partial<Record<string, string>> = {}) {
  return z.object({
    name: z.string().trim().min(1, { error: t(s, "careers.general.err.name") }).max(120),
    email: z.email({ error: t(s, "careers.general.err.email") }).max(200),
    discipline: z.union([z.literal(""), z.enum(departmentSlugs)], { error: t(s, "careers.general.err.discipline") }).default(""),
    cvUrl: httpUrl(t(s, "careers.general.err.cv")),
    portfolioUrl: z.union([z.literal(""), httpUrl(t(s, "careers.general.err.portfolio"))]).default(""),
    note: z.string().trim().max(4000, { error: t(s, "careers.general.err.note") }).default(""),
    consent: z.literal("on", { error: t(s, "careers.general.err.consent") }),
  });
}

/** The general-application schema with the default messages. */
export const generalApplicationSchema = makeGeneralApplicationSchema();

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
