import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHead, StatusPill, fmtDate } from "@/components/admin/ui";
import { env } from "@/env";
import { requireAdmin } from "@/modules/admin/context";
import { integrationStatus, type IntegrationState } from "@/modules/system/integrations";
import {
  adminAccess,
  adminAccounts,
  checkDatabase,
  cronHealth,
  emailBacklog,
  lastCronRun,
  migrationStatus,
  recentErrors,
  recentSignIns,
} from "@/modules/system/queries";

export const metadata: Metadata = { title: "System" };

/** Pill tones: ok, warn and neutral reuse the shared status palette. */
const STATE_PILL: Record<IntegrationState, { status: string; label: string }> = {
  on: { status: "active", label: "On" },
  partial: { status: "draft", label: "Partly set up" },
  off: { status: "archived", label: "Off" },
};

const CRON_PILL = {
  ok: { status: "active", label: "Ran" },
  stale: { status: "failed", label: "Missed a run" },
  failed: { status: "failed", label: "Last run failed" },
  never: { status: "draft", label: "No run yet" },
} as const;

export default async function Page() {
  const { db } = await requireAdmin("/admin/system");
  const e = env();
  const health = await checkDatabase(db);
  const [migrations, cron, backlog, admins, signIns] = await Promise.all([
    migrationStatus(db),
    lastCronRun(db),
    emailBacklog(db),
    adminAccounts(db, e.ADMIN_EMAILS),
    recentSignIns(db),
  ]);
  const errors = await recentErrors(db, cron);
  const integrations = integrationStatus(process.env);
  const cronState = cronHealth(cron);
  const migrationLabel =
    "error" in migrations
      ? "Unknown"
      : migrations.pending.length
        ? `${migrations.pending.length} pending`
        : migrations.ahead
          ? "Ahead of this build"
          : "Up to date";

  return (
    <>
      <PageHead
        title="System"
        lead="Health, integrations and sign-in security at a glance. Settings show as set or missing, never their values."
      />

      <section className="a-card a-kp" aria-label="System status">
        <div>
          <span className="a-hint">Database</span>
          <p className="a-num" style={{ fontSize: 24 }}>
            <StatusPill status={health.ok ? "active" : "failed"} label={health.ok ? "Connected" : "Unreachable"} />
          </p>
          <span className="a-hint">
            {e.DATABASE_URL ? "Neon" : "PGlite (local)"} · {health.ms} ms
          </span>
        </div>
        <div>
          <span className="a-hint">Migrations</span>
          <p className="a-num" style={{ fontSize: 24 }}>
            <StatusPill
              status={"error" in migrations || migrations.pending.length ? "failed" : migrations.ahead ? "draft" : "active"}
              label={migrationLabel}
            />
          </p>
          <span className="a-hint">{"error" in migrations ? migrations.error : `${migrations.applied} of ${migrations.shipped} applied`}</span>
        </div>
        <div>
          <span className="a-hint">Daily cron</span>
          <p className="a-num" style={{ fontSize: 24 }}>
            <StatusPill status={CRON_PILL[cronState].status} label={CRON_PILL[cronState].label} />
          </p>
          <span className="a-hint">{cron ? fmtDate(cron.at, true) : "Runs at 09:00 Dhaka time"}</span>
        </div>
        <div>
          <span className="a-hint">Email queue</span>
          <p className="a-num">{backlog.waiting}</p>
          <span className="a-hint">
            {backlog.waiting ? `${backlog.retrying} retrying · oldest ${fmtDate(backlog.oldest, true)}` : "Nothing waiting to send"}
          </span>
        </div>
      </section>

      <div className="a-stack" style={{ marginTop: 20 }}>
        <section className="a-card" aria-labelledby="sys-integrations">
          <div className="a-card-h">
            <h2 id="sys-integrations">Integrations</h2>
          </div>
          <div className="a-card-b" style={{ overflowX: "auto" }}>
            <table className="a-tbl">
              <thead>
                <tr>
                  <th scope="col">Service</th>
                  <th scope="col">State</th>
                  <th scope="col">What it means</th>
                </tr>
              </thead>
              <tbody>
                {integrations.map((i) => (
                  <tr key={i.id}>
                    <th scope="row">{i.name}</th>
                    <td>
                      <StatusPill status={STATE_PILL[i.state].status} label={STATE_PILL[i.state].label} />
                    </td>
                    <td className="a-hint">{i.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="a-dg">
          <section className="a-card" aria-labelledby="sys-db">
            <div className="a-card-h">
              <h2 id="sys-db">Database</h2>
            </div>
            <div className="a-card-b a-stack" style={{ gap: 8 }}>
              {health.ok ? (
                <p style={{ margin: 0 }}>
                  Connected to {e.DATABASE_URL ? "Neon" : "PGlite, the local database"} in {health.ms} ms.
                </p>
              ) : (
                <p className="a-banner" data-tone="error" style={{ margin: 0 }}>
                  The database didn&apos;t answer ({health.error}).
                </p>
              )}
              {"error" in migrations ? (
                <p className="a-banner" data-tone="error" style={{ margin: 0 }}>
                  {migrations.error}
                </p>
              ) : (
                <>
                  <p className="a-hint" style={{ margin: 0 }}>
                    Latest migration: <code>{migrations.latestTag ?? "none"}</code>
                    {migrations.pending.length || migrations.ahead ? (
                      <>
                        {" "}
                        · this build expects <code>{migrations.expectedTag}</code>
                      </>
                    ) : null}
                  </p>
                  {migrations.pending.length ? (
                    <p className="a-banner" data-tone="error" style={{ margin: 0 }}>
                      Not applied yet: {migrations.pending.join(", ")}. Run the migration before relying on the new features.
                    </p>
                  ) : null}
                  {migrations.ahead ? (
                    <p className="a-hint" style={{ margin: 0 }}>
                      The database has a migration this build doesn&apos;t know, so a newer deployment has already run.
                    </p>
                  ) : null}
                </>
              )}
            </div>
          </section>

          <section className="a-card" aria-labelledby="sys-cron">
            <div className="a-card-h">
              <h2 id="sys-cron">Daily cron and email</h2>
            </div>
            <div className="a-card-b a-stack" style={{ gap: 8 }}>
              <p style={{ margin: 0 }}>
                {cron ? (
                  <>
                    Last run {fmtDate(cron.at, true)} ({cron.ok ? "finished" : "failed"} in {Math.round(cron.ms / 100) / 10} s).
                    {cron.summary ? <span className="a-hint"> {cron.summary}</span> : null}
                  </>
                ) : (
                  "No run recorded yet. Vercel Cron calls it once a day."
                )}
              </p>
              {cronState === "stale" ? (
                <p className="a-banner" data-tone="error" style={{ margin: 0 }}>
                  More than a day since the last run. Check the cron job in Vercel and that CRON_SECRET is set.
                </p>
              ) : null}
              <p className="a-hint" style={{ margin: 0 }}>
                The job marks overdue invoices, sends their reminders, then sends email queued while the daily Resend cap was reached.{" "}
                <Link href="/admin/email">Email activity</Link>
              </p>
            </div>
          </section>
        </div>

        <section className="a-card" aria-labelledby="sys-admins">
          <div className="a-card-h">
            <h2 id="sys-admins">Owner accounts</h2>
          </div>
          <div className="a-card-b" style={{ overflowX: "auto" }}>
            {admins.length ? (
              <table className="a-tbl">
                <thead>
                  <tr>
                    <th scope="col">Account</th>
                    <th scope="col">Two-factor</th>
                    <th scope="col">Access</th>
                    <th scope="col">Last active</th>
                  </tr>
                </thead>
                <tbody>
                  {admins.map((a) => {
                    const access = adminAccess(a);
                    return (
                      <tr key={a.email}>
                        <th scope="row">
                          {a.email}
                          {a.name ? <span className="a-hint"> · {a.name}</span> : null}
                        </th>
                        <td>
                          <StatusPill status={a.twoFactor ? "active" : a.hasAccount ? "failed" : "archived"} label={a.twoFactor ? "On" : "Off"} />
                        </td>
                        <td className={access.ok ? undefined : "a-hint"}>{access.reason}</td>
                        <td className="a-when">{a.lastActive ? fmtDate(a.lastActive, true) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <EmptyState icon="key">No owner accounts. Set ADMIN_EMAILS and run the admin seed.</EmptyState>
            )}
            <p className="a-hint" style={{ margin: "10px 0 0" }}>
              The console needs all three: an admin role, an address on ADMIN_EMAILS and two-factor.
            </p>
          </div>
        </section>

        <section className="a-card" aria-labelledby="sys-signins">
          <div className="a-card-h">
            <h2 id="sys-signins">Recent sign-ins</h2>
          </div>
          <div className="a-card-b" style={{ overflowX: "auto" }}>
            {signIns.length ? (
              <table className="a-tbl">
                <thead>
                  <tr>
                    <th scope="col">Who</th>
                    <th scope="col">Signed in</th>
                    <th scope="col">Device</th>
                    <th scope="col">IP address</th>
                    <th scope="col">Last active</th>
                  </tr>
                </thead>
                <tbody>
                  {signIns.map((s, i) => (
                    <tr key={`${s.email}-${s.at.toISOString()}-${i}`}>
                      <th scope="row">{s.email}</th>
                      <td className="a-when">{fmtDate(s.at, true)}</td>
                      <td>{s.device}</td>
                      <td>{s.ip ?? "—"}</td>
                      <td className="a-when">{fmtDate(s.lastActive, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState icon="screen">No one is signed in.</EmptyState>
            )}
            <p className="a-hint" style={{ margin: "10px 0 0" }}>
              Sessions that are still open, newest first. Signing out or resetting a password ends a session and removes it here.
            </p>
          </div>
        </section>

        <section className="a-card" aria-labelledby="sys-errors">
          <div className="a-card-h">
            <h2 id="sys-errors">Recent errors</h2>
          </div>
          <div className="a-card-b" style={{ overflowX: "auto" }}>
            {errors.length ? (
              <table className="a-tbl">
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Where</th>
                    <th scope="col">What</th>
                  </tr>
                </thead>
                <tbody>
                  {errors.map((x, i) => (
                    <tr key={`${x.source}-${x.at.toISOString()}-${i}`}>
                      <td className="a-when">{fmtDate(x.at, true)}</td>
                      <td>{x.source}</td>
                      <td>{x.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState icon="check">No errors stored in the last 7 days.</EmptyState>
            )}
            <p className="a-hint" style={{ margin: "10px 0 0" }}>
              Failed or bounced email, queued email that keeps failing, assistant provider errors and a failed daily job. Server
              exceptions are in the Vercel runtime logs.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
