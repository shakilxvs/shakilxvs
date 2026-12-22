/**
 * Seed for the "Worked with" wall: sample brand marks (fictional brands, see
 * src/modules/media/samples.ts). The wall labels them "Sample marks" while any is shown, and the
 * owner replaces them with real client logos in /admin/logos.
 */
import { SAMPLE_LOGOS, sampleImage } from "@/modules/media/samples";
import type { ClientMark } from "./types";

export const CLIENT_MARKS: ClientMark[] = SAMPLE_LOGOS.map((l) => ({ name: l.name, logo: sampleImage(l), href: "" }));
