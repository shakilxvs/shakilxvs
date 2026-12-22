import type { ExperienceEntry } from "@/lib/db/schema";

/** "2024-03" → "Mar 2024". Anything else is returned as is. Pure, safe in client bundles. */
export function monthLabel(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  if (!y || !mo) return m;
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][mo - 1]} ${y}`;
}

/** "Mar 2024 – Present". `present` is the word for an open-ended role. */
export function experienceDates(e: Pick<ExperienceEntry, "start" | "end">, present = "Present"): string {
  return `${monthLabel(e.start)} – ${e.end ? monthLabel(e.end) : present}`;
}
