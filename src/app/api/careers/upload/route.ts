import { NextResponse } from "next/server";
import { env } from "@/env";
import { clientIp, limit } from "@/modules/forms/guard";
import { mediaConfig } from "@/modules/media/config";
import { FILE_GROUPS, FILE_KINDS, type FileKind } from "@/modules/recruitment/form-schema";
import { signApplicantUpload, uploadFormats } from "@/modules/recruitment/uploads";
import { getStrings } from "@/modules/site/site-queries";

export const dynamic = "force-dynamic";


/**
 * Signature for one private applicant upload (CV, portfolio). Public, so it is rate limited per
 * IP. The public id, the `authenticated` type and the formats are fixed here; the ticket ties
 * the finished upload back to this signature when the application is submitted.
 */
export async function POST(request: Request) {
  const ip = await clientIp();
  const rl = await limit(`form:apply-upload:${ip}`, 20, 10 * 60 * 1000);
  // Messages from Admin → Texts (Apply page); the apply form shows them as they come.
  if (!rl.ok) return NextResponse.json({ error: (await getStrings())["apply.file.err.rate_limit"] }, { status: 429 });

  const cfg = mediaConfig();
  if (!cfg.uploads || !cfg.apiKey || !cfg.apiSecret) {
    return NextResponse.json({ error: (await getStrings())["apply.file.err.off"] }, { status: 503 });
  }
  // The question's file types ({ formats }); pages from before this change send a kind instead.
  const body = (await request.json().catch(() => ({}))) as { formats?: unknown; kind?: string };
  const formats = Array.isArray(body.formats)
    ? uploadFormats(body.formats)
    : uploadFormats(body.kind && body.kind in FILE_KINDS ? FILE_KINDS[body.kind as FileKind].groups.flatMap((g) => [...FILE_GROUPS[g].formats]) : []);
  const signed = signApplicantUpload({ cloud: cfg.cloud, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret, folder: cfg.folder }, formats, env().authSecret);
  return NextResponse.json(signed, { headers: { "Cache-Control": "no-store" } });
}
