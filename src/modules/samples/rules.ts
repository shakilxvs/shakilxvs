/**
 * One rule for what the live site shows, shared by the public queries, the admin and the tests.
 *
 * "Published" means on the live site. Sample content is ordinary publishable content with a
 * `sample` marker (team members, roles, LogBook posts, shop products and Drops): it is live while
 * Settings → "Show sample content" is on (`site_settings.show_placeholders`, default on), and
 * the admin labels it "Sample" either way. Nothing else hides a published item.
 */

/** True when a published item shows publicly: real items always, samples only while the switch is on. */
export function sampleVisible(sample: boolean | null | undefined, showSamples: boolean): boolean {
  return !sample || showSamples;
}

/**
 * The status the admin shows for a row. A published sample while samples are off is not on the
 * live site, so it reads "Hidden (samples off)" instead of "Published".
 */
export function liveStatus(status: string, sample: boolean | null | undefined, showSamples: boolean): string {
  return status === "published" && !sampleVisible(sample, showSamples) ? "samples_off" : status;
}

/** Admin label for the `samples_off` pseudo-status. */
export const SAMPLES_OFF_LABEL = "Hidden (samples off)";
