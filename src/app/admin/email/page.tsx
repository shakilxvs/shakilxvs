import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, StatusPill, fmtDate, statusLabel } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { isEmailStatus, listActivity, queueStatus, templatesInLog, usage, usageByTemplate } from "@/modules/email/activity";
import { getEmailSender } from "@/modules/email";
import { CRITICAL_RESERVE } from "@/modules/email/send";
import { EMAIL_STATUSES } from "@/modules/email/schema";
import { DrainForm } from "./forms";
import { DateInput } from "@/components/admin/controls/date-input";
import { Field } from "@/components/admin/controls/field";
import { Select } from "@/components/admin/controls/select";

export const metadata: Metadata = { title: "Activity" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const day = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

export default async function Page({ searchParams }: PageProps<"/admin/email">) {
  const { db } = await requireAdmin("/admin/email");
  const sp = await searchParams;
  const template = one(sp.template).slice(0, 60);
  const rawStatus = one(sp.status);
  const status = isEmailStatus(rawStatus) ? rawStatus : undefined;
  const from = day(one(sp.from));
  const to = day(one(sp.to));
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);

  const [log, u, byTemplate, queue, templates] = await Promise.all([
    listActivity(db, { template: template || undefined, status, from: from || undefined, to: to || undefined, page }),
    usage(db),
    usageByTemplate(db),
    queueStatus(db),
    templatesInLog(db),
  ]);
  const hasTransport = getEmailSender().hasTransport;
  const room = Math.max(0, u.dailyLimit - CRITICAL_RESERVE - u.today);
  const maxBar = Math.max(1, ...byTemplate.map((t) => t.n));

  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    if (template) q.set("template", template);
    if (status) q.set("status", status);
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return s ? `/admin/email?${s}` : "/admin/email";
  };
  const filtered = Boolean(template || status || from || to);

  return (
    <div className="e-lg2">
      <section className="a-card" aria-labelledby="log-h">
        <div className="a-card-h">
          <h2 id="log-h">Email log</h2>
          <span className="a-hint">Addresses are stored only as a hash and domain.</span>
        </div>
        <form className="a-filters" method="get" action="/admin/email" aria-label="Filter the email log" style={{ padding: "16px 22px", margin: 0 }}>
          <Field id="el-tpl" label="Template" style={{ margin: 0 }}>
            <Select id="el-tpl" name="template" defaultValue={template ?? ""} options={[{ value: "", label: "All templates" }, ...templates.map((t) => ({ value: t, label: t }))]} />
          </Field>
          <Field id="el-status" label="Status" style={{ margin: 0 }}>
            <Select id="el-status" name="status" defaultValue={status ?? ""} options={[{ value: "", label: "Any status" }, ...EMAIL_STATUSES.map((s) => ({ value: s, label: statusLabel(s) }))]} />
          </Field>
          <Field id="el-from" label="From" style={{ margin: 0 }}>
            <DateInput id="el-from" name="from" defaultValue={from ?? ""} />
          </Field>
          <Field id="el-to" label="To" style={{ margin: 0 }}>
            <DateInput id="el-to" name="to" defaultValue={to ?? ""} />
          </Field>
          <div style={{ display: "flex", gap: 8, alignItems: "end" }}>
            <button className="btn bs a-btn" type="submit">
              Filter
            </button>
            {filtered ? (
              <Link className="btn bs a-btn" href="/admin/email">
                Clear
              </Link>
            ) : null}
          </div>
        </form>
        {log.rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th scope="col">Template</th>
                  <th scope="col">To</th>
                  <th scope="col">Status</th>
                  <th scope="col">Events</th>
                  <th scope="col">When</th>
                </tr>
              </thead>
              <tbody>
                {log.rows.map((r) => {
                  const tags = r.tags ?? {};
                  return (
                    <tr key={r.id}>
                      <td>
                        <strong>{r.template}</strong>
                        <div className="e-id">
                          {r.category}
                          {tags.broadcast ? (
                            <>
                              {" · "}
                              <Link href={`/admin/email/broadcasts/${tags.broadcast}`}>broadcast</Link>
                            </>
                          ) : tags.kind ? (
                            ` · ${tags.kind}`
                          ) : null}
                        </div>
                      </td>
                      <td>•••@{r.toDomain}</td>
                      <td>
                        <StatusPill status={r.status} />
                        {r.error ? <div className="e-id">{r.error}</div> : null}
                      </td>
                      <td>
                        {r.events.length ? (
                          <details>
                            <summary>{r.events.length} event{r.events.length === 1 ? "" : "s"}</summary>
                            <ul className="e-events">
                              {r.events.map((e) => (
                                <li key={e.id}>
                                  <span>{e.type.replace(/^email\./, "")}</span>
                                  <span>{fmtDate(e.at, true)}</span>
                                </li>
                              ))}
                            </ul>
                          </details>
                        ) : (
                          <span className="a-hint">None yet</span>
                        )}
                      </td>
                      <td className="a-when">{fmtDate(r.sentAt ?? r.createdAt, true)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={filtered ? "filter" : "mail"} href={filtered ? "/admin/email" : undefined} cta="Clear filters">
            {filtered ? "No emails match these filters." : "No email has been sent yet. Every email the site sends is listed here."}
          </EmptyState>
        )}
        {page > 1 || log.more ? (
          <nav className="e-note" aria-label="Pages" style={{ display: "flex", gap: 12 }}>
            {page > 1 ? <Link href={pageHref(page - 1)}>Newer</Link> : null}
            <span>Page {page}</span>
            {log.more ? <Link href={pageHref(page + 1)}>Older</Link> : null}
          </nav>
        ) : null}
      </section>

      <aside className="e-side" aria-label="Usage and queue">
        <section className="a-card" aria-labelledby="quota-h">
          <div className="a-card-h">
            <h2 id="quota-h">Free tier</h2>
          </div>
          <div className="a-card-b">
            <p className="e-big">
              {u.today}
              <small> / {u.dailyLimit} in the last 24 hours</small>
            </p>
            <p className="a-hint" style={{ margin: "0 0 14px" }}>
              {u.month.toLocaleString("en")} of {u.monthlyLimit.toLocaleString("en")} this month. {CRITICAL_RESERVE} a day stay reserved for sign-in and
              security mail.
            </p>
            {byTemplate.length ? (
              <>
                <h3>By template</h3>
                <ul className="e-bars">
                  {byTemplate.map((t) => (
                    <li key={t.template}>
                      <div className="e-row">
                        <span>{t.template}</span>
                        <span>{t.n}</span>
                      </div>
                      <span className="e-bar" aria-hidden="true">
                        <span style={{ width: `${Math.round((t.n / maxBar) * 100)}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        </section>

        <section className="a-card" aria-labelledby="queue-h" style={{ marginTop: 20 }}>
          <div className="a-card-h">
            <h2 id="queue-h">Queue</h2>
            <StatusPill status={queue.total ? "queued" : "skipped"} label={queue.total ? `${queue.total} waiting` : "Empty"} />
          </div>
          <div className="a-card-b">
            {queue.total ? (
              <>
                <p className="a-hint" style={{ marginTop: 0 }}>
                  {queue.broadcast ? `${queue.broadcast} from broadcasts. ` : ""}
                  {queue.retrying ? `${queue.retrying} retrying after an error. ` : ""}
                  Oldest from {fmtDate(queue.oldest, true)}. The daily job sends what fits under the limit.
                </p>
                <ul className="e-events" style={{ marginBottom: 14 }}>
                  {queue.items.map((q) => (
                    <li key={q.id}>
                      <span>{q.template}</span>
                      <span>{fmtDate(q.createdAt, true)}</span>
                      {q.attempts ? <span>{q.attempts} tries</span> : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="a-hint" style={{ marginTop: 0 }}>
                Nothing waiting. Email over the daily limit and every broadcast go through here.
              </p>
            )}
            {!hasTransport ? (
              <p className="a-hint" style={{ marginBottom: 0 }}>
                RESEND_API_KEY isn&apos;t set here, so nothing can be sent.
              </p>
            ) : (
              // Stays mounted when the queue empties, so the run's result stays on screen.
              <DrainForm queued={queue.total} room={room} />
            )}
          </div>
        </section>
      </aside>
    </div>
  );
}
