import { signParams } from "@/modules/media/cloudinary";

/**
 * Cloudinary Admin API helpers shared by uploads that must be re-checked on Cloudinary's side
 * (hub profile photos, careers application files): read a stored asset back, or delete it.
 */

export type ResourceType = "image" | "raw";

export type CloudinaryCfg = { cloud: string; apiKey: string; apiSecret: string; folder: string };

export class CloudinaryCheckError extends Error {}

export type RemoteAsset = { assetId: string; publicId: string; bytes: number; format: string | null; version: number | null; resourceType: ResourceType; type: string };

const basic = (cfg: CloudinaryCfg) => `Basic ${Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString("base64")}`;

/** Admin API (read-only): the asset as Cloudinary stored it, or null when it doesn't exist. */
export async function fetchAsset(
  cfg: CloudinaryCfg,
  resource: ResourceType,
  publicId: string,
  fetchImpl: typeof fetch = fetch,
  delivery: "authenticated" | "upload" = "authenticated",
): Promise<RemoteAsset | null> {
  const url = `https://api.cloudinary.com/v1_1/${cfg.cloud}/resources/${resource}/${delivery}/${publicId.split("/").map(encodeURIComponent).join("/")}`;
  const res = await fetchImpl(url, { headers: { Authorization: basic(cfg) }, signal: AbortSignal.timeout(15_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new CloudinaryCheckError(`Cloudinary could not be checked (${res.status}). Try again.`);
  const d = (await res.json()) as { asset_id?: string; public_id?: string; bytes?: number; format?: string; version?: number; resource_type?: string; type?: string };
  if (!d.asset_id || !d.public_id) return null;
  return {
    assetId: d.asset_id,
    publicId: d.public_id,
    bytes: Number(d.bytes ?? 0),
    format: d.format ?? null,
    version: d.version ?? null,
    resourceType: d.resource_type === "raw" ? "raw" : "image",
    type: d.type ?? "",
  };
}

/** Deletes an asset. True when Cloudinary confirms it is gone ("ok" or "not found"). */
export async function destroyAsset(
  cfg: CloudinaryCfg,
  a: { publicId: string; resourceType: string },
  fetchImpl: typeof fetch = fetch,
  delivery: "authenticated" | "upload" = "authenticated",
): Promise<boolean> {
  const params = { invalidate: "true", public_id: a.publicId, timestamp: Math.floor(Date.now() / 1000), type: delivery };
  const body = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: cfg.apiKey, signature: signParams(params, cfg.apiSecret) });
  try {
    const res = await fetchImpl(`https://api.cloudinary.com/v1_1/${cfg.cloud}/${a.resourceType === "raw" ? "raw" : "image"}/destroy`, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(15_000),
    });
    const d = (await res.json().catch(() => ({}))) as { result?: string };
    return res.ok && ["ok", "not found"].includes(String(d.result ?? "").toLowerCase());
  } catch {
    return false;
  }
}
