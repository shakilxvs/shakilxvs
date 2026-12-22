import { NextResponse } from "next/server";
import { requireAdmin } from "@/modules/admin/context";
import { auditAdmin } from "@/modules/admin/write";
import { signParams } from "@/modules/media/cloudinary";
import { mediaConfig } from "@/modules/media/config";
import { privateUploadParams } from "@/modules/shop/files";

export const dynamic = "force-dynamic";

/**
 * Admin-only signature for one private upload (a digital product's file). The folder and
 * `type=authenticated` are fixed here, so the file's plain URL never works; buyers get it
 * through /api/shop/download only.
 */
export async function POST() {
  const ctx = await requireAdmin("/admin/shop/products");
  const cfg = mediaConfig();
  if (!cfg.uploads || !cfg.apiKey || !cfg.apiSecret) {
    return NextResponse.json({ error: "Uploads are not configured. Paste the file's Cloudinary public ID instead." }, { status: 503 });
  }
  const params = privateUploadParams(cfg.folder);
  const signature = signParams(params, cfg.apiSecret);
  await auditAdmin(ctx, "shop.sign", "product", "-", { folder: params.folder });
  return NextResponse.json({ cloudName: cfg.cloud, apiKey: cfg.apiKey, ...params, signature }, { headers: { "Cache-Control": "no-store" } });
}
