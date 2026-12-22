import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/guard";
import { limit } from "@/modules/forms/guard";
import { signParams } from "@/modules/media/cloudinary";
import { mediaConfig } from "@/modules/media/config";
import { portfolioImagePrefix } from "@/modules/portfolio/images";

export const dynamic = "force-dynamic";

/**
 * Signature for one portfolio image (avatar, cover, link thumbnail or work image). The public id
 * is fixed to the member's own prefix and files can't overwrite each other; the save checks the
 * prefix and the real size again (modules/portfolio/images.ts).
 */
export async function POST() {
  const session = await requireRole("team", "/hub/portfolio");
  const rl = await limit(`hub:portfolio-img:${session.user.id}`, 30, 10 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "Too many uploads. Try again in a few minutes." }, { status: 429 });
  const cfg = mediaConfig();
  if (!cfg.uploads || !cfg.apiKey || !cfg.apiSecret) {
    return NextResponse.json({ error: "Image uploads are not available right now." }, { status: 503 });
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    public_id: `${portfolioImagePrefix(cfg.folder, session.user.id)}${timestamp}${Math.floor(Math.random() * 1000)}`,
    timestamp,
    allowed_formats: "jpg,jpeg,png,webp",
    overwrite: "false",
  };
  return NextResponse.json(
    { uploadUrl: `https://api.cloudinary.com/v1_1/${cfg.cloud}/image/upload`, fields: { ...params, api_key: cfg.apiKey, signature: signParams(params, cfg.apiSecret) } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
