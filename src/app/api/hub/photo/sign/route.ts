import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/guard";
import { signParams } from "@/modules/media/cloudinary";
import { mediaConfig } from "@/modules/media/config";
import { limit } from "@/modules/forms/guard";

export const dynamic = "force-dynamic";

/**
 * Signature for a team member's profile photo. The public id is fixed to the member's own
 * prefix (team/<user id>-<time>) and only images are allowed, so the signature can't be used
 * to write anywhere else, and it can't overwrite an existing file (so an approved photo can't be
 * swapped later with the same signature). The saved photo is checked against that prefix (hub-actions).
 */
export async function POST() {
  const session = await requireRole("team", "/hub/profile");
  const rl = await limit(`hub:photo:${session.user.id}`, 10, 10 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "Too many uploads. Try again in a few minutes." }, { status: 429 });
  const cfg = mediaConfig();
  if (!cfg.uploads || !cfg.apiKey || !cfg.apiSecret) {
    return NextResponse.json({ error: "Photo uploads are not available right now." }, { status: 503 });
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: `${cfg.folder}/team/${session.user.id}-${timestamp}`, timestamp, allowed_formats: "jpg,jpeg,png,webp", overwrite: "false" };
  return NextResponse.json(
    { uploadUrl: `https://api.cloudinary.com/v1_1/${cfg.cloud}/image/upload`, fields: { ...params, api_key: cfg.apiKey, signature: signParams(params, cfg.apiSecret) } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
