/**
 * Seed for the "Worked with" wall: sample brand marks (fictional brands, see
 * src/modules/media/samples.ts), flagged as samples in /admin/logos only, never on the wall.
 * The owner replaces them with real client logos there.
 */
import { SAMPLE_LOGOS, sampleImage } from "@/modules/media/samples";
import type { ClientMark } from "./types";

export const CLIENT_MARKS: ClientMark[] = SAMPLE_LOGOS.map((l) => ({ name: l.name, logo: sampleImage(l), href: "" }));
