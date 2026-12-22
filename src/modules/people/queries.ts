import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { getShowSamples } from "@/modules/settings/queries";
import { DISCIPLINES, PEOPLE } from "./content";
import { dbListPeople, type PublicPerson } from "./repo";
import type { DisciplineCount, Person } from "./types";

/** Active people who may appear: the DB when it is the content source, else the seed. */
const source = (): Promise<PublicPerson[]> =>
  readContent({
    tag: CONTENT_TAGS.people,
    key: ["list"],
    db: dbListPeople,
    seed: () => PEOPLE.map((p) => ({ ...p, listed: true })),
  });

function strip(p: PublicPerson): Person {
  const { listed, ...person } = p;
  void listed;
  return person;
}

/** Listed people in order. Sample people follow the sample content switch unless overridden. */
async function visible(includeSamples?: boolean): Promise<Person[]> {
  const withSamples = includeSamples ?? (await getShowSamples());
  return (await source())
    .filter((p) => p.listed && (withSamples || !p.sample))
    .sort((a, b) => a.order - b.order)
    .map(strip);
}

/** Read API for the team. */
export async function listPeople(opts: { discipline?: string; includeSamples?: boolean } = {}): Promise<Person[]> {
  return (await visible(opts.includeSamples)).filter((p) => !opts.discipline || p.discipline === opts.discipline);
}

/** A profile page: listed or unlisted people. A sample person only while sample content is on. */
export async function getPerson(handle: string): Promise<Person | null> {
  const p = (await source()).find((x) => x.handle === handle);
  if (!p || (p.sample && !(await getShowSamples()))) return null;
  return strip(p);
}

export async function getFounder(): Promise<Person> {
  const f = (await source()).find((p) => p.isFounder);
  if (f) return strip(f);
  const seeded = PEOPLE.find((p) => p.isFounder);
  if (!seeded) throw new Error("people content has no founder");
  return seeded;
}

/**
 * Everyone with a public profile page at /team/<handle>, listed or not (sample people only
 * while sample content is on). `includeSamples: false` leaves samples out, for the sitemap and
 * the assistant index: sample profiles are never indexed.
 */
export async function listProfilePeople(opts: { includeSamples?: boolean } = {}): Promise<Person[]> {
  const withSamples = opts.includeSamples ?? (await getShowSamples());
  return (await source()).filter((p) => withSamples || !p.sample).map(strip);
}

/** Handles with a public profile page (see listProfilePeople). */
export async function listPersonHandles(opts: { includeSamples?: boolean } = {}): Promise<string[]> {
  return (await listProfilePeople(opts)).map((p) => p.handle);
}

/** Disciplines that have at least one visible person, with counts, for the Team filter. */
export async function listDisciplines(opts: { includeSamples?: boolean } = {}): Promise<DisciplineCount[]> {
  const people = await visible(opts.includeSamples);
  return DISCIPLINES.map((d) => ({ ...d, count: people.filter((p) => p.discipline === d.slug).length })).filter((d) => d.count > 0);
}

/** Display name of a discipline slug. */
export function disciplineName(slug: string): string {
  return DISCIPLINES.find((d) => d.slug === slug)?.name ?? slug;
}
