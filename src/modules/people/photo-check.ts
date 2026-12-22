import { destroyAsset, fetchAsset, type CloudinaryCfg } from "@/modules/work/attachments";

/** Largest profile photo the hub accepts. */
export const HUB_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/**
 * The browser reports a photo's size; Cloudinary's signature doesn't cover it. So, like the other
 * uploads, read the stored photo back from Cloudinary (Admin API) and check its real size before
 * saving it to a profile. An oversized photo is deleted, since hub photos are public.
 */
export async function checkHubPhoto(cfg: CloudinaryCfg, publicId: string, fetchImpl: typeof fetch = fetch): Promise<{ ok: true } | { ok: false; message: string }> {
  let real: Awaited<ReturnType<typeof fetchAsset>>;
  try {
    real = await fetchAsset(cfg, "image", publicId, fetchImpl, "upload");
  } catch {
    return { ok: false, message: "We couldn't check this photo just now. Try again in a minute." };
  }
  if (!real) return { ok: false, message: "That photo upload couldn't be found. Upload it again." };
  if (real.bytes <= 0 || real.bytes > HUB_PHOTO_MAX_BYTES) {
    await destroyAsset(cfg, { publicId: real.publicId, resourceType: "image" }, fetchImpl, "upload");
    return { ok: false, message: "Photos must be 5 MB or smaller. Choose a smaller one." };
  }
  return { ok: true };
}
