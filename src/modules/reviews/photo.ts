import "server-only";
import { z } from "zod";
import type { ImageRef } from "@/lib/db/schema";
import { parseCloudinaryUrl } from "@/modules/media/cloudinary";
import { mediaConfig } from "@/modules/media/config";
import { checkHubPhoto } from "@/modules/people/photo-check";
import { cloudinaryResponseSignature } from "@/modules/recruitment/uploads";

/**
 * A reviewer's optional photo: uploaded straight to Cloudinary with a signature from
 * /api/review/photo/sign, which pins the public id to this review's own prefix. Before it is
 * saved, the upload is checked here: Cloudinary's response signature, that prefix, and its real
 * size (an oversized photo is deleted). Clients never see the media library.
 */

const upload = z.object({
  publicId: z.string().max(300),
  version: z.coerce.number().int().positive(),
  signature: z.string().regex(/^[a-f0-9]{40}$/),
  secureUrl: z.url(),
  width: z.coerce.number().int().min(1).max(20000),
  height: z.coerce.number().int().min(1).max(20000),
});

/** Where one review's photo may go: `<folder>/reviews/<owner>-<time>`. */
export function reviewPhotoPrefix(folder: string, owner: string) {
  return `${folder}/reviews/${owner}-`;
}

export async function verifyReviewPhoto(raw: string, owner: string, alt: string): Promise<{ ok: true; photo: ImageRef | null } | { ok: false }> {
  if (!raw) return { ok: true, photo: null };
  const cfg = mediaConfig();
  if (!cfg.apiKey || !cfg.apiSecret) return { ok: false };
  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false };
  }
  const up = upload.safeParse(json);
  if (!up.success) return { ok: false };
  const asset = parseCloudinaryUrl(up.data.secureUrl, cfg.cloud);
  const signed =
    up.data.publicId.startsWith(reviewPhotoPrefix(cfg.folder, owner)) &&
    cloudinaryResponseSignature(up.data.publicId, up.data.version, cfg.apiSecret) === up.data.signature;
  if (!asset || asset.kind !== "image" || !signed || !asset.path.startsWith(`v${up.data.version}/${up.data.publicId}.`)) return { ok: false };
  const size = await checkHubPhoto({ cloud: cfg.cloud, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret, folder: cfg.folder }, up.data.publicId);
  if (!size.ok) return { ok: false };
  return { ok: true, photo: { path: asset.path, alt, width: up.data.width, height: up.data.height } };
}
