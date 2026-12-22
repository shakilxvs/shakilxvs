import type { ImageRef } from "@/lib/db/schema";

/**
 * Sample images: stand-ins the owner replaces in the admin. Every one lives in our Cloudinary
 * under `samples/`, so the site never hotlinks a stock host. The production build uploads any
 * that are missing (src/modules/media/sample-upload.ts), so nothing here needs a manual step.
 *
 * Photos are from Pexels (free to use, no attribution required: https://www.pexels.com/license/),
 * fetched as 1600px-wide WebP. Sources and licences: assets/samples/CREDITS.md.
 * Logo marks are fictional brands drawn for this site from open-licence (OFL) fonts in
 * assets/samples/logos. They are not any real company's logo.
 */

/** Cloudinary accepts any version number; a fixed `v1` keeps paths valid before and after upload. */
const VERSION = "v1";

export type SampleAsset = {
  /** Cloudinary public id, always under `samples/`. */
  publicId: string;
  format: "webp" | "svg";
  /** Where the upload reads from: a repo file, or a remote https URL Cloudinary fetches. */
  source: { file: string } | { url: string };
  width: number;
  height: number;
  alt: string;
};

export const SAMPLE_PREFIX = "samples/";

export function samplePath(a: Pick<SampleAsset, "publicId" | "format">): string {
  return `${VERSION}/${a.publicId}.${a.format}`;
}

export function sampleImage(a: SampleAsset): ImageRef {
  return { path: samplePath(a), alt: a.alt, width: a.width, height: a.height };
}

/** True for a stored path that points at one of these sample assets. */
export function isSamplePath(path: string | null | undefined): boolean {
  return Boolean(path && /^(v\d+\/)?samples\//.test(path));
}

/** Pexels serves a fixed crop as WebP, so the stored size is exact (each about 250 KB or less). */
function pexels(id: number, width: number, height: number) {
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&fit=crop&fm=webp&w=${width}&h=${height}`;
}

function photo(publicId: string, id: number, width: number, height: number, alt: string): SampleAsset {
  return { publicId: `${SAMPLE_PREFIX}${publicId}`, format: "webp", source: { url: pexels(id, width, height) }, width, height, alt };
}

export const SAMPLE_PHOTOS = {
  warehouse: photo("work/warehouse-aisle", 4483610, 1600, 1200, "A long warehouse aisle lined with orange pallet racking and boxed stock"),
  homeware: photo("work/ceramic-vases", 33126633, 1600, 1200, "Two speckled ceramic vases, cream glaze over a sandy base, on a wooden table"),
  support: photo("work/support-desk", 7709089, 1600, 1200, "A support agent in a headset working at a laptop in a bright office"),
  courier: photo("work/courier-scan", 7362883, 1600, 1200, "A courier in a van checking a parcel label against a phone"),
  roaster: photo("work/coffee-roaster", 4820850, 1600, 1200, "A coffee roaster at work beside a grinder and a row of kraft coffee bags"),
  analytics: photo("work/analytics-laptop", 577210, 1600, 1200, "A laptop on a sofa showing a dashboard of charts"),
  studio: photo("about/studio-table", 4623208, 1600, 686, "A small team around a shared table with laptops and coffee, talking through a design"),
  remote: photo("about/remote-call", 5486096, 1600, 1067, "A laptop showing a video call with teammates in a grid"),
} satisfies Record<string, SampleAsset>;

/** Sample team portraits, 4:5. Stand-ins for real members; the people they show are not on the team. */
export const SAMPLE_PORTRAITS = {
  designLead: photo("team/design-lead", 10953168, 1200, 1500, "Portrait of a smiling woman in a black blazer"),
  engineer: photo("team/full-stack-engineer", 8498700, 1200, 1500, "Portrait of a smiling man in a white t-shirt"),
  growth: photo("team/growth-marketer", 38670596, 1200, 1500, "Portrait of a smiling man in a cream sweater"),
  projectManager: photo("team/project-manager", 29995646, 1200, 1500, "Portrait of a smiling woman in a navy suit"),
  qa: photo("team/qa-engineer", 40409558, 1200, 1500, "Portrait of a smiling man in a grey shirt"),
} satisfies Record<string, SampleAsset>;

/** Fictional brand marks for the "Worked with" wall. Name, file slug and drawn width (all 320 high). */
const LOGOS: [name: string, slug: string, width: number][] = [
  ["Tidewell Freight", "tidewell-freight", 1012],
  ["Fernhollow", "fernhollow", 992],
  ["Orbitline", "orbitline", 828],
  ["Kestrel & Vale", "kestrel-vale", 1156],
  ["Halcyra", "halcyra", 636],
  ["Quillmark", "quillmark", 824],
  ["Brightloom", "brightloom", 920],
  ["Marrow & Pine", "marrow-pine", 1196],
  ["Ondra Health", "ondra-health", 1068],
  ["Cinderbox", "cinderbox", 920],
  ["Paperkite", "paperkite", 792],
  ["Lumora", "lumora", 1108],
];

export const SAMPLE_LOGOS: (SampleAsset & { name: string })[] = LOGOS.map(([name, slug, width]) => ({
  name,
  publicId: `${SAMPLE_PREFIX}logos/${slug}`,
  format: "svg",
  source: { file: `assets/samples/logos/${slug}.svg` },
  width,
  height: 320,
  alt: name,
}));

/** Everything the build makes sure exists in Cloudinary. */
export const SAMPLE_ASSETS: SampleAsset[] = [...SAMPLE_LOGOS, ...Object.values(SAMPLE_PHOTOS), ...Object.values(SAMPLE_PORTRAITS)];
