import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, StatusPill, fmtDate, statusLabel } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { SUPPRESSION_REASONS, type SuppressionReason } from "@/modules/email/schema";
import { countSuppressions, listSuppressions } from "@/modules/email/suppressions";
import { SuppressForm, UnsuppressForm } from "../forms";

export const metadata: Metadata = { title: "Suppressions" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const REASON_HELP: Record<SuppressionReason, string> = {
  bounced: "Hard bounce reported by Resend. Blocks everything except sign-in and security mail.",
  complained: "Marked as spam. Blocks everything except sign-in and security mail.",
  unsubscribed: "Used an unsubscribe link. Blocks broadcasts only; they can opt back in by signing up again.",
  manual: "Added here by an admin. Blocks everything except sign-in and security mail.",
};

export default async function Page({ searchParams }: PageProps<"/admin/email/suppressions">) {
  const { db } = await requireAdmin("/admin/email/suppressions");
  const sp = await searchParams;
  const raw = one(sp.reason);
  const removed = one(sp.removed) === "1";
  const reason = (SUPPRESSION_REASONS as readonly string[]).includes(raw) ? (raw as SuppressionReason) : undefined;
  const [rows, counts] = await Promise.all([listSuppressions(db, { reason, limit: 200 }), countSuppressions(db)]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="e-lg2">
      {removed ? (
        <p className="a-banner" data-tone="ok" role="status" style={{ gridColumn: "1 / -1", margin: 0 }}>
          Removed. This address can receive email again.
        </p>
      ) : null}
      {/* The list and the legend that explains it, beside the form that adds to it. */}
      <div className="a-stack">
        <section className="a-card" aria-labelledby="sup-h">
          <div className="a-card-h">
            <h2 id="sup-h">Suppressed addresses</h2>
          </div>
          <div style={{ padding: "16px 22px 0" }}>
            <nav className="seg" aria-label="Filter by reason" style={{ flexWrap: "wrap" }}>
              {(["all", ...SUPPRESSION_REASONS] as const).map((r) => {
                const on = r === "all" ? !reason : reason === r;
                return (
                  <Link
                    key={r}
                    className="sg"
                    href={r === "all" ? "/admin/email/suppressions" : `/admin/email/suppressions?reason=${r}`}
                    aria-current={on ? "page" : undefined}
                    style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}
                  >
                    {r === "all" ? "All" : statusLabel(r)}
                    <span className="a-hint">{r === "all" ? total : counts[r]}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
          {rows.length ? (
            <div className="a-tbl-wrap">
              <table className="a-tbl">
                <thead>
                  <tr>
                    <th scope="col">Address</th>
                    <th scope="col">Reason</th>
                    <th scope="col">Note</th>
                    <th scope="col">Since</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>{r.hint}</td>
                      <td>
                        <StatusPill status={r.reason} />
                      </td>
                      <td>{r.note || <span className="a-hint">None</span>}</td>
                      <td className="a-when">{fmtDate(r.createdAt, true)}</td>
                      <td>
                        {r.reason === "unsubscribed" ? (
                          <span className="a-hint">Only they can undo this</span>
                        ) : (
                          <UnsuppressForm id={r.id} hint={r.hint} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={reason ? "filter" : "shield"}>
              {reason ? "Nothing suppressed for this reason." : "No suppressed addresses. Bounces and spam complaints land here on their own."}
            </EmptyState>
          )}
        </section>
        <section className="a-card" aria-labelledby="why-h">
          <div className="a-card-h">
            <h2 id="why-h">What each reason does</h2>
          </div>
          <div className="a-card-b">
            <dl className="e-reasons">
              {SUPPRESSION_REASONS.map((r) => (
                <div key={r}>
                  <dt>
                    <StatusPill status={r} />
                  </dt>
                  <dd className="a-hint" style={{ margin: "6px 0 0" }}>
                    {REASON_HELP[r]}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </div>
      <aside className="e-side" aria-label="Suppress an address">
        <section className="a-card" aria-labelledby="add-h">
          <div className="a-card-h">
            <h2 id="add-h">Suppress an address</h2>
          </div>
          <div className="a-card-b">
            <SuppressForm />
          </div>
        </section>
      </aside>
    </div>
  );
}
