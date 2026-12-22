import "server-only";
import { z } from "zod";
import { parseCloudinaryUrl } from "@/modules/media/cloudinary";
import { mediaConfig } from "@/modules/media/config";
import { checkHubPhoto } from "@/modules/people/photo-check";
import { cloudinaryResponseSignature } from "@/modules/recruitment/uploads";
import type { PortfolioImage } from "./data";

/** Uploads for a member's portfolio live under <folder>/portfolio/<user id>-<time>. */
export function portfolioImagePrefix(folder: string, userId: string) {
  return `${folder}/portfolio/${userId}-`;
}

/** True when a stored path is one of this member's own portfolio uploads. */
export function isOwnPortfolioPath(path: string, folder: string, userId: string): boolean {
  const m = path.match(/^v\d+\/(.+)\.(jpg|jpeg|png|webp)$/);
  return Boolean(m && m[1].startsWith(portfolioImagePrefix(folder, userId)) && /^[A-Za-z0-9/_-]+$/.test(m[1]));
}

export const uploadResult = z.object({
  publicId: z.string().max(300),
  version: z.coerce.number().int().positive(),
  signature: z.string().regex(/^[a-f0-9]{40}$/),
  secureUrl: z.url(),
  width: z.coerce.number().int().min(1).max(20000),
  height: z.coerce.number().int().min(1).max(20000),
});

/**
 * Checks a fresh Cloudinary upload (signed response, the member's own prefix, real size under
 * 5 MB) and returns the image to store. Oversized files are deleted by checkHubPhoto.
 */
export async function verifyUpload(userId: string, raw: unknown): Promise<{ ok: true; image: PortfolioImage } | { ok: false; message: string }> {
  const cfg = mediaConfig();
  if (!cfg.apiKey || !cfg.apiSecret) return { ok: false, message: "Image uploads are not available right now." };
  const up = uploadResult.safeParse(raw);
  if (!up.success) return { ok: false, message: "That upload couldn't be verified. Upload it again." };
  const asset = parseCloudinaryUrl(up.data.secureUrl, cfg.cloud);
  const signed =
    up.data.publicId.startsWith(portfolioImagePrefix(cfg.folder, userId)) &&
    cloudinaryResponseSignature(up.data.publicId, up.data.version, cfg.apiSecret) === up.data.signature;
  if (!asset || asset.kind !== "image" || !signed || !asset.path.startsWith(`v${up.data.version}/${up.data.publicId}.`) || !isOwnPortfolioPath(asset.path, cfg.folder, userId)) {
    return { ok: false, message: "That upload couldn't be verified. Upload it again." };
  }
  const size = await checkHubPhoto({ cloud: cfg.cloud, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret, folder: cfg.folder }, up.data.publicId);
  if (!size.ok) return { ok: false, message: size.message.replace("Photos", "Images").replace("photo", "image") };
  return { ok: true, image: { path: asset.path, width: up.data.width, height: up.data.height, alt: "" } };
}
