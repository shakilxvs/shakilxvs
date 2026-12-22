import { NextResponse } from "next/server";
import { env } from "@/env";
import { clientIp, limit } from "@/modules/forms/guard";
import { mediaConfig } from "@/modules/media/config";
import type { FileKind } from "@/modules/recruitment/form-schema";
import { signApplicantUpload } from "@/modules/recruitment/uploads";

export const dynamic = "force-dynamic";

const KINDS: FileKind[] = ["documents", "images", "any"];

/**
 * Signature for one private applicant upload (CV, portfolio). Public, so it is rate limited per
 * IP. The public id, the `authenticated` type and the formats are fixed here; the ticket ties
 * the finished upload back to this signature when the application is submitted.
 */
export async function POST(request: Request) {
  const ip = await clientIp();
  const rl = await limit(`form:apply-upload:${ip}`, 20, 10 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "Too many uploads. Try again in a few minutes." }, { status: 429 });

  const cfg = mediaConfig();
  if (!cfg.uploads || !cfg.apiKey || !cfg.apiSecret) {
    return NextResponse.json({ error: "File uploads are not available right now." }, { status: 503 });
  }
  const body = (await request.json().catch(() => ({}))) as { kind?: string };
  const kind = KINDS.includes(body.kind as FileKind) ? (body.kind as FileKind) : "documents";
  const signed = signApplicantUpload({ cloud: cfg.cloud, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret, folder: cfg.folder }, kind, env().authSecret);
  return NextResponse.json(signed, { headers: { "Cache-Control": "no-store" } });
}
