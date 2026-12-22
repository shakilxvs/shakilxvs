import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RichPreview } from "@/components/admin/rich-text/rich-preview";
import { StatusPill, fmtDate, statusLabel } from "@/components/admin/ui";
import { env } from "@/env";
import { requireAdmin } from "@/modules/admin/context";
import { AUDIENCES, isAudienceKey } from "@/modules/email/audiences";
import { broadcastStats, getBroadcast, previewAudience } from "@/modules/email/broadcasts";
import { BROADCAST_DAILY_LIMIT } from "@/modules/email/send";
import { BroadcastForm, CancelBroadcastForm, SendBroadcastForm } from "../../forms";
import { audienceOptions } from "../audience-options";

export const metadata: Metadata = { title: "Broadcast" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const count = (v: string | string[] | undefined) => {
  const n = Number.parseInt(Array.isArray(v) ? (v[0] ?? "") : (v ?? ""), 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export default async function Page({ params, searchParams }: PageProps<"/admin/email/broadcasts/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { db } = await requireAdmin(`/admin/email/broadcasts/${id}`);
  if (!UUID.test(id)) notFound();
  const b = await getBroadcast(db, id);
  if (!b) notFound();

  if (b.status === "draft") {
    const [audiences, reach] = await Promise.all([audienceOptions(db), previewAudience(db, b.audiences, env().authSecret)]);
    const days = Math.ceil(reach.total / BROADCAST_DAILY_LIMIT);
    return (
      <div className="e-lg2">
        <section className="a-card" aria-labelledby="bd-h">
          <div className="a-card-h">
            <h2 id="bd-h">Edit draft</h2>
            <Link href="/admin/email/broadcasts">All broadcasts</Link>
          </div>
          <div className="a-card-b">
            <BroadcastForm
              draft={{
                id: b.id,
                subject: b.subject,
                preview: b.preview,
                bodyMarkdown: b.bodyMarkdown,
                ctaLabel: b.ctaLabel,
                ctaUrl: b.ctaUrl,
                audiences: b.audiences,
              }}
              audiences={audiences}
            />
          </div>
        </section>
        <aside className="a-card e-side" aria-labelledby="send-h">
          <div className="a-card-h">
            <h2 id="send-h">Send</h2>
            <StatusPill status="draft" />
          </div>
          <div className="a-card-b">
            <p className="e-big">
              {reach.total}
              <small> recipient{reach.total === 1 ? "" : "s"}</small>
            </p>
            <p className="a-hint">
              From the saved audiences: {b.audiences.map((a) => (isAudienceKey(a) ? AUDIENCES[a].label : a)).join(", ")}.
              {reach.suppressed ? ` ${reach.suppressed} suppressed address${reach.suppressed === 1 ? " is" : "es are"} left out.` : ""}
              {reach.duplicates ? ` ${reach.duplicates} duplicate${reach.duplicates === 1 ? "" : "s"} merged.` : ""}
            </p>
            {reach.total ? (
              <>
                <p className="a-hint">
                  Goes through the queue, {BROADCAST_DAILY_LIMIT} a day at most
                  {days > 1 ? `, so it takes about ${days} days` : ""}. Save the draft first if you changed it.
                </p>
                <SendBroadcastForm id={b.id} total={reach.total} />
              </>
            ) : (
              <p className="a-hint" style={{ marginBottom: 0 }}>
                Nobody in these audiences has opted in yet.
              </p>
            )}
          </div>
        </aside>
      </div>
    );
  }

  const stats = (await broadcastStats(db, [b.id])).get(b.id) ?? {};
  const waiting = stats.queued ?? 0;
  const queued = count(sp.queued);
  const skipped = count(sp.skipped) ?? 0;
  const cancelled = count(sp.cancelled);
  let flash = "";
  if (cancelled !== null) flash = `Cancelled. ${cancelled} unsent email${cancelled === 1 ? " was" : "s were"} removed from the queue.`;
  else if (queued === 0) flash = "Nobody to send to: no one in these audiences has opted in, or all of them are suppressed.";
  else if (queued !== null)
    flash = `${queued} email${queued === 1 ? "" : "s"} queued. They go out under the daily limit, ${BROADCAST_DAILY_LIMIT} broadcast emails a day at most.${
      skipped ? ` ${skipped} skipped (suppressed or already sent).` : ""
    }`;
  return (
    <div className="e-lg2">
      {flash ? (
        <p className="a-banner" data-tone="ok" role="status" style={{ gridColumn: "1 / -1", margin: 0 }}>
          {flash}
        </p>
      ) : null}
      <section className="a-card" aria-labelledby="bv-h">
        <div className="a-card-h">
          <h2 id="bv-h">{b.subject}</h2>
          <StatusPill status={b.status} />
        </div>
        <dl className="e-meta">
          <dt>Audiences</dt>
          <dd>{b.audiences.map((a) => (isAudienceKey(a) ? AUDIENCES[a].label : a)).join(", ")}</dd>
          <dt>Queued</dt>
          <dd>
            {b.recipientCount} recipient{b.recipientCount === 1 ? "" : "s"}, {fmtDate(b.queuedAt, true)}
          </dd>
          {b.ctaUrl ? (
            <>
              <dt>Button</dt>
              <dd>
                {b.ctaLabel} → {b.ctaUrl}
              </dd>
            </>
          ) : null}
        </dl>
        <div className="a-card-b">
          <RichPreview value={b.bodyMarkdown} />
        </div>
      </section>
      <aside className="a-card e-side" aria-labelledby="bs-h">
        <div className="a-card-h">
          <h2 id="bs-h">Delivery</h2>
        </div>
        <div className="a-card-b">
          {Object.keys(stats).length ? (
            <ul className="e-bars">
              {Object.entries(stats).map(([s, n]) => (
                <li key={s} className="e-row" style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>{statusLabel(s)}</span>
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="a-hint">No emails logged.</p>
          )}
          {b.status === "queued" && waiting ? (
            <div style={{ marginTop: 16 }}>
              <p className="a-hint">{waiting} still waiting in the queue.</p>
              <CancelBroadcastForm id={b.id} />
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
