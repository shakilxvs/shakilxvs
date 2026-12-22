/**
 * Seed for the "Worked with" wall: empty. The wall shows only marks the owner adds in
 * Admin → Logos (a real client's logo, uploaded there, or the client's name as a text mark).
 * The fictional sample brand marks (src/modules/media/samples.ts) are never seeded or shown:
 * an unlabelled wall of invented brands would read as a false client claim.
 */
import type { ClientMark } from "./types";

export const CLIENT_MARKS: ClientMark[] = [];
