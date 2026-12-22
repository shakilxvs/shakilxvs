import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, StatusPill, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { AUDIENCES, isAudienceKey } from "@/modules/email/audiences";
import { broadcastStats, listBroadcasts } from "@/modules/email/broadcasts";
import { countSubscribers } from "@/modules/email/subscribers";

export const metadata: Metadata = { title: "Broadcasts" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/email/broadcasts");
  const [rows, subs] = await Promise.all([listBroadcasts(db), countSubscribers(db)]);
  const stats = await broadcastStats(
    db,
    rows.map((r) => r.id),
  );
  return (
    <div className="e-lg2">
      <section className="a-card" aria-labelledby="bc-h">
        <div className="a-card-h">
          <h2 id="bc-h">Broadcasts</h2>
          <Link className="btn bp a-btn" href="/admin/email/broadcasts/new">
            New broadcast
          </Link>
        </div>
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th scope="col">Subject</th>
                  <th scope="col">Audiences</th>
                  <th scope="col">Status</th>
                  <th scope="col">Sent</th>
                  <th scope="col">Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => {
                  const s = stats.get(b.id) ?? {};
                  const sent = (s.sent ?? 0) + (s.delivered ?? 0) + (s.opened ?? 0) + (s.clicked ?? 0);
                  return (
                    <tr key={b.id}>
                      <td>
                        <Link href={`/admin/email/broadcasts/${b.id}`}>
                          <strong>{b.subject}</strong>
                        </Link>
                      </td>
                      <td>{b.audiences.map((a) => (isAudienceKey(a) ? AUDIENCES[a].label : a)).join(", ")}</td>
                      <td>
                        <StatusPill status={b.status} />
                      </td>
                      <td>{b.status === "draft" ? <span className="a-hint">Not yet</span> : `${sent} of ${b.recipientCount}`}</td>
                      <td className="a-date">{fmtDate(b.updatedAt, true)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/email/broadcasts/new" cta="New broadcast">
            No broadcasts yet.
          </EmptyState>
        )}
      </section>
      <aside className="a-card e-side" aria-label="Subscribers">
        <div className="a-card-h">
          <h2>Opt-in list</h2>
        </div>
        <div className="a-card-b">
          <p className="e-big">
            {subs.confirmed}
            <small> confirmed</small>
          </p>
          <p className="a-hint">
            {subs.pending} waiting to confirm, {subs.unsubscribed} unsubscribed. People join from the site footer or the brief form, then confirm by
            email.
          </p>
          <p className="a-hint" style={{ marginBottom: 0 }}>
            Broadcasts go only to people who confirmed, never to anyone suppressed, and at most 60 a day so transactional mail always has room.
            Every one carries a one-click unsubscribe link.
          </p>
        </div>
      </aside>
    </div>
  );
}
