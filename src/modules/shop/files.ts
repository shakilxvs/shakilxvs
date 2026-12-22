import { signParams } from "@/modules/media/cloudinary";

/**
 * Private digital files on Cloudinary (uploaded with type=authenticated, so their plain URLs
 * don't work). Buyers get a link to our own download route, which checks the order and then
 * redirects to a Cloudinary download URL signed here and valid for a few minutes.
 * https://cloudinary.com/documentation/image_upload_api_reference#download_method
 */
export function privateDownloadUrl(opts: {
  cloud: string;
  apiKey: string;
  apiSecret: string;
  publicId: string;
  resourceType: string;
  format: string;
  /** Seconds the Cloudinary URL stays valid. */
  ttl?: number;
  now?: number;
}): string {
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  const params: Record<string, string | number> = {
    public_id: opts.publicId,
    type: "authenticated",
    attachment: "true",
    timestamp: now,
    expires_at: now + (opts.ttl ?? 600),
  };
  if (opts.format) params.format = opts.format;
  const signature = signParams(params, opts.apiSecret);
  const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), signature, api_key: opts.apiKey });
  const type = /^(image|video|raw)$/.test(opts.resourceType) ? opts.resourceType : "raw";
  return `https://api.cloudinary.com/v1_1/${opts.cloud}/${type}/download?${qs.toString()}`;
}

/** Signed params for one private upload from the admin browser (folder and type fixed here). */
export function privateUploadParams(folder: string, now = Date.now()) {
  return { folder: `${folder}/private`, timestamp: Math.floor(now / 1000), type: "authenticated" };
}
