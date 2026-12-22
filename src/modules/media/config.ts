import "server-only";
import { env } from "@/env";

/** Upload settings; `uploads` is false when the API key or secret is missing (paste-only mode). */
export function mediaConfig() {
  const e = env();
  return {
    cloud: e.CLOUDINARY_CLOUD_NAME,
    folder: e.CLOUDINARY_UPLOAD_FOLDER,
    apiKey: e.CLOUDINARY_API_KEY ?? null,
    apiSecret: e.CLOUDINARY_API_SECRET ?? null,
    uploads: Boolean(e.CLOUDINARY_API_KEY && e.CLOUDINARY_API_SECRET),
  };
}
