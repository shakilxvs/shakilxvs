/**
 * Seed for the "Worked with" strip: the real clients behind our published case studies
 * (src/modules/projects/content.ts), as text wordmarks. No logo is invented: a logo is added
 * in the admin (/admin/logos) once the client's real mark is in our Cloudinary.
 */
import { PROJECTS } from "@/modules/projects/content";
import type { ClientMark } from "./types";

export const CLIENT_MARKS: ClientMark[] = [...PROJECTS]
  .filter((p) => p.client.trim() && !p.draft)
  .sort((a, b) => Number(b.featured) - Number(a.featured) || a.order - b.order)
  .filter((p, i, all) => all.findIndex((q) => q.client === p.client) === i)
  .map((p) => ({ name: p.client.trim(), logo: null, href: `/work/${p.slug}` }));
