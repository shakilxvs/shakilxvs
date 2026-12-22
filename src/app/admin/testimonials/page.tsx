import type { Metadata } from "next";
import { Reorder } from "@/components/admin/reorder";
import { EmptyState, PageHead, StatusPill, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminListTestimonials } from "@/modules/showcase/admin";
import { moveTestimonial, setTestimonial } from "@/modules/showcase/admin-actions";

export const metadata: Metadata = { title: "Testimonials" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/testimonials");
  const rows = await adminListTestimonials(db);
  return (
    <>
      <PageHead
        title="Testimonials"
        lead="Client words exactly as given. They can be published, hidden or featured, never edited. The featured published one shows on the home page."
      />
      <section className="a-card" aria-label="Testimonials">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-num-col">Order</th>
                  <th>Testimonial</th>
                  <th>Status</th>
                  <th>Given</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id}>
                    <td className="a-num-col">
                      <Reorder label={r.name} first={i === 0} last={i === rows.length - 1} move={moveTestimonial.bind(null, r.id)} />
                    </td>
                    <td style={{ maxWidth: 520 }}>
                      <strong>{r.name}</strong>
                      {r.featured ? " · featured" : ""}
                      <span className="a-sub">{[r.role, r.company, r.project, r.country].filter(Boolean).join(" · ")}</span>
                      <span className="a-sub" style={{ whiteSpace: "pre-line" }}>
                        {r.quote}
                      </span>
                    </td>
                    <td>
                      <StatusPill status={r.status} />
                    </td>
                    <td>{fmtDate(r.givenAt)}</td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {r.status !== "published" ? (
                          <form action={setTestimonial.bind(null, r.id, "publish")}>
                            <button className="btn bs a-btn" type="submit">
                              Publish<span className="sr-only"> {r.name}</span>
                            </button>
                          </form>
                        ) : (
                          <form action={setTestimonial.bind(null, r.id, "unpublish")}>
                            <button className="btn bs a-btn" type="submit">
                              Unpublish<span className="sr-only"> {r.name}</span>
                            </button>
                          </form>
                        )}
                        <form action={setTestimonial.bind(null, r.id, r.featured ? "unfeature" : "feature")}>
                          <button className="btn bs a-btn" type="submit">
                            {r.featured ? "Unfeature" : "Feature"}
                            <span className="sr-only"> {r.name}</span>
                          </button>
                        </form>
                        {r.status !== "archived" ? (
                          <form action={setTestimonial.bind(null, r.id, "archive")}>
                            <button className="btn bs a-btn" type="submit">
                              Archive<span className="sr-only"> {r.name}</span>
                            </button>
                          </form>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState>No testimonials yet. The legacy import (scripts/legacy-import.ts) brings in the approved reviews from the old site.</EmptyState>
        )}
      </section>
    </>
  );
}
