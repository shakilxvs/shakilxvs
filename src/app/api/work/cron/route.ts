import { NextResponse } from "next/server";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { siteUrl } from "@/lib/site-url";
import { sendEmail } from "@/modules/email";
import { verifyCron } from "@/modules/work/cron";
import { runWorkSweep } from "@/modules/work/reminders";

export const dynamic = "force-dynamic";

/**
 * Work reminders on demand (delayed tasks + the owner's deadline digest). The daily Vercel cron
 * already runs the same sweep; this endpoint lets a Cloudflare Worker cron run it every few
 * minutes, like XVSTask did. Signed with WORK_CRON_SECRET (HMAC, five-minute window).
 * Body: optional JSON `{ "dryRun": true }` to count without claiming or sending.
 */
export async function POST(request: Request) {
  const secret = env().WORK_CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "WORK_CRON_SECRET is not set" }, { status: 503 });
  const body = await request.text();
  if (body.length > 1024 || !verifyCron(secret, request.headers.get("x-work-timestamp"), request.headers.get("x-work-signature"), body)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let dryRun = false;
  if (body) {
    try {
      dryRun = (JSON.parse(body) as { dryRun?: unknown }).dryRun === true;
    } catch {
      return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
    }
  }
  try {
    const result = await runWorkSweep(getDb(), { dryRun, send: sendEmail, base: siteUrl() });
    console.info(JSON.stringify({ event: "cron.work_sweep", source: "worker", delayed: result.delayed, runs: result.digest.runs.length, dryRun }));
    return NextResponse.json({ ok: true, result }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const code = (err as { cause?: { code?: string }; code?: string })?.cause?.code ?? (err as { code?: string })?.code;
    console.error(JSON.stringify({ event: "cron.work_sweep_failed", code: code ?? null }));
    return NextResponse.json({ error: "Sweep failed" }, { status: 500 });
  }
}
