import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { clientIp, limit } from "@/modules/forms/guard";
import { signParams } from "@/modules/media/cloudinary";
import { mediaConfig } from "@/modules/media/config";
import { reviewPhotoPrefix } from "@/modules/reviews/photo";
import { portalClient } from "@/modules/reviews/portal";
import { findReviewRequest } from "@/modules/reviews/requests";

export const dynamic = "force-dynamic";

const body = z.union([z.object({ token: z.string().max(100) }), z.object({ clientId: z.uuid() })]);

/**
 * Signature for one reviewer's photo. Only an open review link, or a signed-in client for their
 * own client record, gets one. The public id is pinned to that review's prefix, images only,
 * no overwrite, so the signature can't write anywhere else; the saved photo is checked against
 * the same prefix (src/modules/reviews/photo.ts).
 */
export async function POST(req: Request) {
  const ip = await clientIp();
  const rl = await limit(`review:photo:${ip}`, 10, 10 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "Too many uploads. Try again in a few minutes." }, { status: 429 });
  const cfg = mediaConfig();
  if (!cfg.uploads || !cfg.apiKey || !cfg.apiSecret) return NextResponse.json({ error: "Photo uploads are not available right now." }, { status: 503 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  let owner: string | null = null;
  if ("token" in parsed.data) {
    const found = await findReviewRequest(getDb(), parsed.data.token);
    if (found?.state === "open") owner = found.request.id;
  } else {
    const session = await getSession();
    const mine = session ? await portalClient(getDb(), session.user.id, parsed.data.clientId) : null;
    if (mine && mine.id === parsed.data.clientId) owner = `c-${mine.id}`;
  }
  if (!owner) return NextResponse.json({ error: "This review link is no longer active." }, { status: 403 });

  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: `${reviewPhotoPrefix(cfg.folder, owner)}${timestamp}`, timestamp, allowed_formats: "jpg,jpeg,png,webp", overwrite: "false" };
  return NextResponse.json(
    { uploadUrl: `https://api.cloudinary.com/v1_1/${cfg.cloud}/image/upload`, fields: { ...params, api_key: cfg.apiKey, signature: signParams(params, cfg.apiSecret) } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
