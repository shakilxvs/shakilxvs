import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { siteUrl } from "@/lib/site-url";
import { drainEmailQueue, sendEmail } from "@/modules/email";
import { notifyReminder } from "@/modules/payments/notify";
import { runOverdueCheck } from "@/modules/payments/service";
import { runWorkSweep } from "@/modules/work/reminders";

export const dynamic = "force-dynamic";

function authorized(header: string | null, secret: string): boolean {
  const a = Buffer.from(header ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Daily Vercel Cron (vercel.json). First the invoice check: open invoices past their due date
 * become overdue and get a reminder (at most 3, a week apart). Then it sends mail that was
 * queued when the daily Resend cap was hit. Work reminders (delayed tasks, the owner's deadline
 * digest) run in between; /api/work/cron can run them more often.
 * Only Vercel Cron knows CRON_SECRET; without it set, the route refuses everything.
 */
export async function GET(request: Request) {
  const secret = env().CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (!authorized(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const invoices = await overdueCheck();
  const work = await workSweep();
  const result = await drainEmailQueue();
  console.info(JSON.stringify({ event: "cron.email_queue", result, invoices, work }));
  return NextResponse.json({ ok: true, result, invoices, work }, { headers: { "Cache-Control": "no-store" } });
}

/** Never lets an invoice problem stop the email queue. Logs counts only. */
async function overdueCheck() {
  try {
    const r = await runOverdueCheck(getDb());
    const sent = await Promise.all(r.reminders.map(({ invoice, client }) => notifyReminder(invoice, client)));
    return { checked: r.checked, markedOverdue: r.markedOverdue, reminders: sent.filter(Boolean).length };
  } catch (err) {
    const code = (err as { code?: string; cause?: { code?: string } })?.cause?.code ?? (err as { code?: string })?.code;
    console.error(JSON.stringify({ event: "cron.invoices_failed", code: code ?? null }));
    return { error: true };
  }
}

/** Never lets a Work reminder problem stop the email queue. Logs counts only. */
async function workSweep() {
  try {
    const r = await runWorkSweep(getDb(), { send: sendEmail, base: siteUrl() });
    return { delayed: r.delayed.claimed, digests: r.digest.runs.filter((x) => x.status === "sent").length };
  } catch (err) {
    const code = (err as { code?: string; cause?: { code?: string } })?.cause?.code ?? (err as { code?: string })?.code;
    console.error(JSON.stringify({ event: "cron.work_failed", code: code ?? null }));
    return { error: true };
  }
}
