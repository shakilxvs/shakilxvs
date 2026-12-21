import { NextResponse } from "next/server";
import { requireAdmin } from "@/modules/admin/context";
import { auditAdmin } from "@/modules/admin/write";
import { signParams } from "@/modules/media/cloudinary";
import { mediaConfig } from "@/modules/media/config";

export const dynamic = "force-dynamic";

/**
 * Admin-only signature for one direct browser upload to Cloudinary. The folder and timestamp
 * are fixed here, so a signature can't be reused to write elsewhere (it expires in 1 hour).
 */
export async function POST() {
  const ctx = await requireAdmin("/admin/media");
  const cfg = mediaConfig();
  if (!cfg.uploads || !cfg.apiKey || !cfg.apiSecret) {
    return NextResponse.json({ error: "Uploads are not configured. Paste a Cloudinary link instead." }, { status: 503 });
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder: cfg.folder, timestamp };
  const signature = signParams(params, cfg.apiSecret);
  await auditAdmin(ctx, "media.sign", "media", "-", { folder: cfg.folder });
  return NextResponse.json(
    { cloudName: cfg.cloud, apiKey: cfg.apiKey, folder: cfg.folder, timestamp, signature },
    { headers: { "Cache-Control": "no-store" } },
  );
}
