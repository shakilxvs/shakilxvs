import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { ADVISORY, FAQS, PRACTICES, PROCESS, type Pastel, type Practice } from "./content";
import { dbListPractices } from "./repo";

const seed = () => [...PRACTICES].sort((a, b) => a.order - b.order);

/** Names and pastels of practices seen in DB reads, so the sync lookups below know new ones. */
const known = new Map<string, Practice>(PRACTICES.map((p) => [p.slug, p]));

/**
 * Read API for practices: the `services` table when the DB is the content source
 * (cached, refreshed on publish), else the seed in ./content.
 */
export async function listPractices(): Promise<Practice[]> {
  const list = await readContent({ tag: CONTENT_TAGS.services, key: ["list"], db: dbListPractices, seed });
  for (const p of list) known.set(p.slug, p);
  return list;
}

export async function getPractice(slug: string): Promise<Practice | null> {
  return (await listPractices()).find((p) => p.slug === slug) ?? null;
}

export async function listPracticeSlugs(): Promise<string[]> {
  return (await listPractices()).map((p) => p.slug);
}

export async function getServiceExtras() {
  return { process: PROCESS, faqs: FAQS, advisory: ADVISORY };
}

/** Name lookup for tags and filters (sync: seed plus any practice already read from the DB). */
export function practiceName(slug: string) {
  return known.get(slug)?.name ?? slug;
}

/** Pastel lookup for cards tinted by their practice (sync, like practiceName). */
export function practicePastel(slug: string): Pastel {
  return known.get(slug)?.pastel ?? 1;
}
