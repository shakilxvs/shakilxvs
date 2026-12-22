import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { drainEmailQueue } from "@/modules/email";
import { notifyReminder } from "@/modules/payments/notify";
import { runOverdueCheck } from "@/modules/payments/service";
import { recordCronRun } from "@/modules/system/queries";

export const dynamic = "force-dynamic";

function authorized(header: string | null, secret: string): boolean {
  const a = Buffer.from(header ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Daily Vercel Cron (vercel.json). First the invoice check: open invoices past their due date
 * become overdue and get a reminder (at most 3, a week apart). Then it sends mail that was
 * queued when the daily Resend cap was hit.
 * Only Vercel Cron knows CRON_SECRET; without it set, the route refuses everything.
 */
export async function GET(request: Request) {
  const secret = env().CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (!authorized(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const started = Date.now();
  const invoices = await overdueCheck();
  let result: Awaited<ReturnType<typeof drainEmailQueue>>;
  try {
    result = await drainEmailQueue();
  } catch (err) {
    await recordCronRun(getDb(), { at: new Date().toISOString(), ok: false, ms: Date.now() - started, summary: `Email queue failed (${(err as Error).name}).` });
    throw err;
  }
  console.info(JSON.stringify({ event: "cron.email_queue", result, invoices }));
  await recordCronRun(getDb(), {
    at: new Date().toISOString(),
    ok: !("error" in invoices),
    ms: Date.now() - started,
    summary: cronSummary(invoices, result),
  });
  return NextResponse.json({ ok: true, result, invoices }, { headers: { "Cache-Control": "no-store" } });
}

/** One line of counts for Admin → System. */
function cronSummary(invoices: Awaited<ReturnType<typeof overdueCheck>>, mail: Awaited<ReturnType<typeof drainEmailQueue>>) {
  const inv = "error" in invoices ? "Invoice check failed." : `${invoices.markedOverdue} invoice${invoices.markedOverdue === 1 ? "" : "s"} marked overdue, ${invoices.reminders} reminder${invoices.reminders === 1 ? "" : "s"} sent.`;
  return `${inv} Queue: ${mail.sent} sent, ${mail.failed} failed, ${mail.waiting} still waiting.`;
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
