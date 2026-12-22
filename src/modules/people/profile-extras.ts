import { z } from "zod";
import type { ExperienceEntry, ProfileProject } from "@/lib/db/schema";
import { json, lines } from "@/modules/admin/form-data";
import { findTech } from "@/modules/tech/registry";

/**
 * Skills, technologies, experience and projects on a team profile. One set of rules for the hub
 * (the member's own draft) and the admin person form: both send the same field names
 * (ProfileExtrasFields), and both validate them here.
 */

export const MAX_SKILLS = 20;
export const MAX_TECH = 24;
export const MAX_EXPERIENCE = 12;
export const MAX_PROJECTS = 12;

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, { error: "Use a month like 2024-03." });
const httpsOrEmpty = z
  .string()
  .trim()
  .max(500)
  .refine((s) => s === "" || /^https:\/\/\S+$/.test(s), {
    error: "Use a full https:// link.",
  });

export const experienceEntry = z
  .object({
    role: z.string().trim().min(1, { error: "Give every role a title." }).max(80),
    org: z.string().trim().max(80).default(""),
    start: month,
    end: z.union([month, z.literal("")]).default(""),
    summary: z.string().trim().max(300, { error: "Keep each summary under 300 characters." }).default(""),
  })
  .refine((e) => !e.end || e.end >= e.start, {
    error: "A role can't end before it starts.",
    path: ["end"],
  });

export const profileProject = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("work"),
    slug: z.string().regex(/^[a-z0-9-]{1,120}$/, { error: "Pick a project." }),
  }),
  z.object({
    kind: z.literal("free"),
    title: z.string().trim().min(1, { error: "Give every project a title." }).max(80),
    url: httpsOrEmpty.default(""),
    year: z.union([z.string().regex(/^(19|20)\d{2}$/, { error: "Use a year like 2024." }), z.literal("")]).default(""),
    summary: z.string().trim().max(200, { error: "Keep each summary under 200 characters." }).default(""),
  }),
]);

/** Known technology keys only, in the order given, without repeats. */
const techKeys = z
  .array(z.string().max(60))
  .max(MAX_TECH, { error: `Pick at most ${MAX_TECH} technologies.` })
  .transform((keys) => [...new Set(keys.map((k) => findTech(k)?.key).filter((k): k is string => Boolean(k)))]);

/** The form fields (FormData strings) → typed values. JSON fields come from hidden inputs. */
export const profileExtrasFields = {
  skills: lines(MAX_SKILLS, 60),
  technologies: json(techKeys.nullable()).transform((v) => v ?? []),
  experience: json(
    z
      .array(experienceEntry)
      .max(MAX_EXPERIENCE, { error: `Add at most ${MAX_EXPERIENCE} roles.` })
      .nullable(),
  ).transform((v): ExperienceEntry[] => v ?? []),
  projects: json(
    z
      .array(profileProject)
      .max(MAX_PROJECTS, { error: `Add at most ${MAX_PROJECTS} projects.` })
      .nullable(),
  ).transform((v): ProfileProject[] =>
    (v ?? []).filter((p, i, all) => p.kind === "free" || all.findIndex((q) => q.kind === "work" && q.slug === p.slug) === i),
  ),
};

export type ProfileExtras = {
  skills: string[];
  technologies: string[];
  experience: ExperienceEntry[];
  projects: ProfileProject[];
};

export const EMPTY_EXTRAS: ProfileExtras = {
  skills: [],
  technologies: [],
  experience: [],
  projects: [],
};

/** "2024-03" → "Mar 2024". */
import { experienceDates } from "./experience-dates";

export { experienceDates, monthLabel } from "./experience-dates";

/** Plain-text summaries for the admin review list (one item per line). */
export function describeTech(keys: readonly string[]): string {
  return keys.map((k) => findTech(k)?.name ?? k).join(", ");
}

export function describeExperience(list: readonly ExperienceEntry[]): string {
  return list.map((e) => `${e.role}${e.org ? `, ${e.org}` : ""} (${experienceDates(e)})${e.summary ? `: ${e.summary}` : ""}`).join("\n");
}

export function describeProjects(list: readonly ProfileProject[], work: readonly { slug: string; title: string }[] = []): string {
  return list
    .map((p) =>
      p.kind === "work"
        ? `${work.find((w) => w.slug === p.slug)?.title ?? p.slug} (studio project)`
        : `${p.title}${p.year ? ` (${p.year})` : ""}${p.url ? ` ${p.url}` : ""}${p.summary ? `: ${p.summary}` : ""}`,
    )
    .join("\n");
}
