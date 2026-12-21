import { showPlaceholders } from "@/lib/flags";
import { DISCIPLINES, PEOPLE } from "./content";
import type { DisciplineCount, Person } from "./types";

const visible = (includePlaceholders = showPlaceholders) =>
  [...PEOPLE].filter((p) => includePlaceholders || !p.placeholder).sort((a, b) => a.order - b.order);

/** Read API for the team. Async so Phase 6 can switch to the DB without touching pages. */
export async function listPeople(opts: { discipline?: string; includePlaceholders?: boolean } = {}): Promise<Person[]> {
  return visible(opts.includePlaceholders).filter((p) => !opts.discipline || p.discipline === opts.discipline);
}

export async function getPerson(handle: string): Promise<Person | null> {
  return PEOPLE.find((p) => p.handle === handle && !p.placeholder) ?? null;
}

export async function getFounder(): Promise<Person> {
  const f = PEOPLE.find((p) => p.isFounder);
  if (!f) throw new Error("people content has no founder");
  return f;
}

/** Handles with a public profile page (placeholders have none). */
export async function listPersonHandles(): Promise<string[]> {
  return PEOPLE.filter((p) => !p.placeholder).map((p) => p.handle);
}

/** Disciplines that have at least one visible person, with counts, for the Team filter. */
export async function listDisciplines(opts: { includePlaceholders?: boolean } = {}): Promise<DisciplineCount[]> {
  const people = visible(opts.includePlaceholders);
  return DISCIPLINES.map((d) => ({ ...d, count: people.filter((p) => p.discipline === d.slug).length })).filter((d) => d.count > 0);
}

/** Display name of a discipline slug. */
export function disciplineName(slug: string): string {
  return DISCIPLINES.find((d) => d.slug === slug)?.name ?? slug;
}
