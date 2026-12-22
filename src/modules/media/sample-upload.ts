import { readFile } from "node:fs/promises";
import path from "node:path";
import { signParams } from "./cloudinary";
import { SAMPLE_ASSETS, samplePath, type SampleAsset } from "./samples";

/**
 * Makes sure every sample asset (./samples.ts) exists in our Cloudinary. Run by the Vercel build
 * (scripts/vercel-build.ts) with the build's own CLOUDINARY_API_* variables, so no key leaves
 * Vercel. Idempotent: an asset already delivered is left alone, and uploads never overwrite.
 */

type Fetch = typeof fetch;

export type SampleUploadReport = { present: number; uploaded: string[]; failed: { publicId: string; reason: string }[] };

/** Runs on Vercel builds that have upload keys. SAMPLE_ASSETS=0 skips it. */
export function sampleAssetsGate(env: Record<string, string | undefined>): { run: boolean; reason: string } {
  if (env.SAMPLE_ASSETS === "0") return { run: false, reason: "SAMPLE_ASSETS=0" };
  if (env.VERCEL_ENV !== "production" && env.VERCEL_ENV !== "preview") return { run: false, reason: `VERCEL_ENV=${env.VERCEL_ENV ?? "unset"}` };
  if (!env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) return { run: false, reason: "no Cloudinary upload keys" };
  return { run: true, reason: "" };
}

export function deliveryUrl(cloud: string, a: SampleAsset) {
  return `https://res.cloudinary.com/${cloud}/image/upload/${samplePath(a)}`;
}

/** The signed form fields for one upload. `file` is a data URI (repo file) or a URL Cloudinary fetches. */
export function uploadForm(a: SampleAsset, file: string, apiKey: string, apiSecret: string, timestamp: number): URLSearchParams {
  const params = { overwrite: "false", public_id: a.publicId, timestamp };
  const form = new URLSearchParams({ ...params, timestamp: String(timestamp), file, api_key: apiKey, signature: signParams(params, apiSecret) });
  return form;
}

async function exists(f: Fetch, url: string): Promise<boolean> {
  try {
    const res = await f(url, { method: "HEAD" });
    return res.ok;
  } catch {
    return false; // Unknown: try the upload, which never overwrites.
  }
}

async function fileFor(a: SampleAsset, root: string, read: (p: string) => Promise<Buffer>): Promise<string> {
  if ("url" in a.source) return a.source.url;
  const bytes = await read(path.join(root, a.source.file));
  const mime = a.format === "svg" ? "image/svg+xml" : "image/jpeg";
  return `data:${mime};base64,${bytes.toString("base64")}`;
}

export async function ensureSampleAssets(opts: {
  cloud: string;
  apiKey: string;
  apiSecret: string;
  assets?: SampleAsset[];
  root?: string;
  fetch?: Fetch;
  read?: (p: string) => Promise<Buffer>;
  now?: () => number;
}): Promise<SampleUploadReport> {
  const f = opts.fetch ?? fetch;
  const read = opts.read ?? ((p: string) => readFile(p));
  const root = opts.root ?? process.cwd();
  const report: SampleUploadReport = { present: 0, uploaded: [], failed: [] };
  for (const a of opts.assets ?? SAMPLE_ASSETS) {
    if (await exists(f, deliveryUrl(opts.cloud, a))) {
      report.present++;
      continue;
    }
    try {
      const timestamp = Math.floor((opts.now ?? Date.now)() / 1000);
      const body = uploadForm(a, await fileFor(a, root, read), opts.apiKey, opts.apiSecret, timestamp);
      const res = await f(`https://api.cloudinary.com/v1_1/${opts.cloud}/image/upload`, { method: "POST", body });
      if (!res.ok) {
        const msg = ((await res.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message;
        report.failed.push({ publicId: a.publicId, reason: `HTTP ${res.status}${msg ? `: ${msg}` : ""}` });
      } else {
        report.uploaded.push(a.publicId);
      }
    } catch (err) {
      report.failed.push({ publicId: a.publicId, reason: err instanceof Error ? err.message : String(err) });
    }
  }
  return report;
}
