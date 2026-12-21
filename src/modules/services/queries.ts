import { ADVISORY, FAQS, PRACTICES, PROCESS, type Pastel, type Practice } from "./content";

/**
 * Read API for practices. Async on purpose: Phase 5 swaps the bodies for CMS/DB reads
 * (with `unstable_cache` tags) and the pages keep calling the same functions.
 */
export async function listPractices(): Promise<Practice[]> {
  return [...PRACTICES].sort((a, b) => a.order - b.order);
}

export async function getPractice(slug: string): Promise<Practice | null> {
  return PRACTICES.find((p) => p.slug === slug) ?? null;
}

export async function listPracticeSlugs(): Promise<string[]> {
  return PRACTICES.map((p) => p.slug);
}

export async function getServiceExtras() {
  return { process: PROCESS, faqs: FAQS, advisory: ADVISORY };
}

/** Name lookup for tags and filters (sync: static mapping, no I/O). */
export function practiceName(slug: string) {
  return PRACTICES.find((p) => p.slug === slug)?.name ?? slug;
}

/** Pastel lookup for cards tinted by their practice (sync: static mapping, no I/O). */
export function practicePastel(slug: string): Pastel {
  return PRACTICES.find((p) => p.slug === slug)?.pastel ?? 1;
}
