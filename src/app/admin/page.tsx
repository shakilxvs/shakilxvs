import type { Metadata } from "next";
import Link from "next/link";
import { dhakaGreeting } from "@/lib/format";
import { EmptyState, PageHead, StatusPill, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { describeAction, entityHref, loadDashboard } from "@/modules/admin/dashboard";
import { variantLabel } from "@/modules/shop/cart";
import { lowStock, openOrderCount } from "@/modules/shop/admin";
import { SamplesCard } from "./samples-card";

export const metadata: Metadata = { title: "Overview" };

export default async function Page() {
  // Pages check again: layouts don't re-run on every client navigation.
  const { db } = await requireAdmin("/admin");
  const [d, low, openOrders] = await Promise.all([loadDashboard(db), lowStock(db, 6), openOrderCount(db)]);
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Dhaka",
  }).format(now);
  const rows = [
    { label: "Services", href: "/admin/services", ...d.content.services },
    { label: "Case studies", href: "/admin/projects", ...d.content.projects },
    { label: "Insights", href: "/admin/posts", ...d.content.posts },
    { label: "LogBook", href: "/admin/log", ...d.content.log },
    { label: "Testimonials", href: "/admin/testimonials", published: d.live.areas.testimonials.live, draft: d.live.areas.testimonials.draft },
    { label: "Logos", href: "/admin/logos", published: d.live.areas.logos.live, draft: 0 },
    { label: "Team", href: "/admin/people", published: d.live.areas.people.live, draft: d.live.areas.people.draft },
    { label: "Careers", href: "/admin/jobs", published: d.live.areas.jobs.live, draft: d.live.areas.jobs.draft },
    { label: "Shop products", href: "/admin/shop/products", published: d.live.areas.products.live, draft: d.live.areas.products.draft },
  ];
  return (
    <>
      <PageHead
        title={`${dhakaGreeting(now)}.`}
        lead={`${today}. ${d.newInquiries ? `${d.newInquiries} new ${d.newInquiries === 1 ? "inquiry is" : "inquiries are"} waiting.` : "The inbox is clear."}`}
      >
        <Link className="btn bs a-btn" href="/admin/inquiries">
          Open inbox
        </Link>
      </PageHead>

      {low.length || openOrders ? (
        <section className="a-card" aria-labelledby="shop-alert" style={{ marginBottom: 20 }}>
          <div className="a-card-h">
            <h2 id="shop-alert">Shop</h2>
            <Link href="/admin/shop" className="a-hint">
              Open shop
            </Link>
          </div>
          <div className="a-card-b" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {openOrders ? (
              <p style={{ margin: 0 }}>
                <Link href="/admin/shop/orders">
                  {openOrders} {openOrders === 1 ? "order needs" : "orders need"} you
                </Link>{" "}
                (placed, confirmed or packed).
              </p>
            ) : null}
            {low.length ? (
              <p className="a-banner" data-tone="error" style={{ margin: 0 }}>
                Low stock:{" "}
                {low.map((r, i) => (
                  <span key={i}>
                    {i ? ", " : ""}
                    <Link href={`/admin/shop/products/${r.productId}`}>
                      {r.name}
                      {variantLabel(r) ? ` (${variantLabel(r)})` : ""}
                    </Link>{" "}
                    {r.stock === 0 ? "sold out" : `${r.stock} left`}
                  </span>
                ))}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="a-card a-kp" aria-label="At a glance">
        <div>
          <span className="a-hint">New inquiries</span>
          <p className="a-num">{d.newInquiries}</p>
          <span className="a-hint">{d.openInquiries} open in the pipeline</span>
        </div>
        <div>
          <span className="a-hint">On the live site</span>
          <p className="a-num">{d.published}</p>
          <span className="a-hint">across services, case studies, insights, log</span>
        </div>
        <div>
          <span className="a-hint">Drafts</span>
          <p className="a-num">{d.drafts}</p>
          <span className="a-hint">not on the site yet</span>
        </div>
        <div>
          <span className="a-hint">Team</span>
          <p className="a-num">{d.team}</p>
          <span className="a-hint">
            on the Team page, {d.openJobs} open {d.openJobs === 1 ? "role" : "roles"} on Careers
          </span>
        </div>
      </section>

      <div className="a-dg" style={{ marginTop: 20 }}>
        {/* Two balanced columns: what came in (inquiries, activity) beside what is on the site. */}
        <div className="a-stack">
          <section className="a-card" aria-labelledby="recent-inq">
            <div className="a-card-h">
              <h2 id="recent-inq">Recent inquiries</h2>
              <Link href="/admin/inquiries" className="a-hint">
                All inquiries
              </Link>
            </div>
            {d.recentInquiries.length ? (
              <div className="a-tbl-wrap">
                <table className="a-tbl">
                  <thead>
                    <tr>
                      <th>From</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Received</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.recentInquiries.map((q) => (
                      <tr key={q.id}>
                        <td>
                          <Link href={`/admin/inquiries/${q.id}`}>{q.name}</Link>
                          <span className="a-sub">{q.company || q.ref}</span>
                        </td>
                        <td>{q.type.charAt(0).toUpperCase() + q.type.slice(1)}</td>
                        <td>
                          <StatusPill status={q.status} />
                        </td>
                        <td className="a-when">{fmtDate(q.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon="inbox">No inquiries yet. New messages from the contact form land here.</EmptyState>
            )}
          </section>

          <section className="a-card" aria-labelledby="activity">
            <div className="a-card-h">
              <h2 id="activity">Recent activity</h2>
            </div>
            {d.activity.length ? (
              <ul className="a-feed">
                {d.activity.map((a) => {
                  const href = entityHref(a.entity, a.entityId);
                  const text = describeAction(a.action);
                  return (
                    <li key={a.id}>
                      {href ? <Link href={href}>{text}</Link> : <span>{text}</span>}
                      <span className="a-sub">
                        {a.email ?? "system"} · {fmtDate(a.createdAt, true)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon="clock">Nothing yet. Every change made here is recorded.</EmptyState>
            )}
          </section>
        </div>

        <div className="a-stack">
          <section className="a-card" aria-labelledby="content-sum">
            <div className="a-card-h">
              <h2 id="content-sum">Content</h2>
            </div>
            <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Area</th>
                  <th className="a-num-col">Live</th>
                  <th className="a-num-col">Drafts</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.href}>
                    <td>
                      <Link href={r.href}>{r.label}</Link>
                    </td>
                    <td className="a-num-col">{r.published}</td>
                    <td className="a-num-col">{r.draft}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </section>

          <SamplesCard live={d.live.samplesLive} total={d.live.samplesTotal} showSamples={d.live.showSamples} />
        </div>
      </div>
    </>
  );
}
