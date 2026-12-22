/**
 * The Cloudinary cloud name, read from env so a rename needs no code change (D-021).
 * `NEXT_PUBLIC_` so client components (admin thumbnails) build the same URLs as the server.
 */
export const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "shakilxvs";
export const CLOUD_BASE = `https://res.cloudinary.com/${CLOUD_NAME}/image/upload`;

/** Clouds this account used before a rename. Their URLs are rewritten to the current cloud. */
const LEGACY_CLOUDS = ["dot2ulzin"];

/** Rewrites a Cloudinary URL that still names a legacy cloud. Anything else is returned unchanged. */
export function normalizeCloudUrl(url: string): string {
  for (const old of LEGACY_CLOUDS) {
    if (old === CLOUD_NAME) continue;
    const prefix = `https://res.cloudinary.com/${old}/`;
    if (url.startsWith(prefix)) return `https://res.cloudinary.com/${CLOUD_NAME}/${url.slice(prefix.length)}`;
  }
  return url;
}
