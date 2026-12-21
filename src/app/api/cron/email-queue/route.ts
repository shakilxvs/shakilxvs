import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/env";
import { drainEmailQueue } from "@/modules/email";

export const dynamic = "force-dynamic";

function authorized(header: string | null, secret: string): boolean {
  const a = Buffer.from(header ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Daily Vercel Cron (vercel.json): sends mail that was queued when the daily Resend cap was hit.
 * Only Vercel Cron knows CRON_SECRET; without it set, the route refuses everything.
 */
export async function GET(request: Request) {
  const secret = env().CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (!authorized(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await drainEmailQueue();
  console.info(JSON.stringify({ event: "cron.email_queue", result }));
  return NextResponse.json({ ok: true, result }, { headers: { "Cache-Control": "no-store" } });
}
