import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { getShowPlaceholders } from "@/modules/settings/queries";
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

/** Listed people in order. Placeholder slots follow the showPlaceholders switch unless overridden. */
async function visible(includePlaceholders?: boolean): Promise<Person[]> {
  const withPlaceholders = includePlaceholders ?? (await getShowPlaceholders());
  return (await source())
    .filter((p) => p.listed && (withPlaceholders || !p.placeholder))
    .sort((a, b) => a.order - b.order)
    .map(strip);
}

/** Read API for the team. */
export async function listPeople(opts: { discipline?: string; includePlaceholders?: boolean } = {}): Promise<Person[]> {
  return (await visible(opts.includePlaceholders)).filter((p) => !opts.discipline || p.discipline === opts.discipline);
}

/** A profile page: listed or unlisted people, never placeholder slots. */
export async function getPerson(handle: string): Promise<Person | null> {
  const p = (await source()).find((x) => x.handle === handle && !x.placeholder);
  return p ? strip(p) : null;
}

export async function getFounder(): Promise<Person> {
  const f = (await source()).find((p) => p.isFounder);
  if (f) return strip(f);
  const seeded = PEOPLE.find((p) => p.isFounder);
  if (!seeded) throw new Error("people content has no founder");
  return seeded;
}

/** Handles with a public profile page (placeholders have none). */
export async function listPersonHandles(): Promise<string[]> {
  return (await source()).filter((p) => !p.placeholder).map((p) => p.handle);
}

/** Disciplines that have at least one visible person, with counts, for the Team filter. */
export async function listDisciplines(opts: { includePlaceholders?: boolean } = {}): Promise<DisciplineCount[]> {
  const people = await visible(opts.includePlaceholders);
  return DISCIPLINES.map((d) => ({ ...d, count: people.filter((p) => p.discipline === d.slug).length })).filter((d) => d.count > 0);
}

/** Display name of a discipline slug. */
export function disciplineName(slug: string): string {
  return DISCIPLINES.find((d) => d.slug === slug)?.name ?? slug;
}
