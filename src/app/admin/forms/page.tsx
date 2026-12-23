import type { Metadata } from "next";
import Link from "next/link";
import { DeletedNote, EmptyState, PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminListForms } from "@/modules/recruitment/applications-admin";

export const metadata: Metadata = { title: "Forms" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { db } = await requireAdmin("/admin/forms");
  const rows = await adminListForms(db);
  return (
    <>
      <PageHead
        title="Forms"
        lead={
          <>
            Every form saved on the site. Job application forms live in <Link href="/admin/jobs">Careers</Link>: build a role&apos;s form on its Application form tab, and keep
            reusable ones in <Link href="/admin/jobs/templates">Form templates</Link>.
          </>
        }
      >
        <Link className="btn bs a-btn" href="/admin/jobs/templates">
          Form templates
        </Link>
        <Link className="btn bp a-btn" href="/admin/forms/new">
          New form
        </Link>
      </PageHead>
      <DeletedNote show={sp.deleted === "1"} />
      <section className="a-card" aria-label="Forms">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Form</th>
                  <th>Questions</th>
                  <th>Used by</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={r.template ? `/admin/jobs/templates/${r.id}` : `/admin/forms/${r.id}`}>{r.name}</Link>
                      {r.description ? <span className="a-sub">{r.description}</span> : null}
                    </td>
                    <td>{r.fields}</td>
                    <td>
                      {r.template ? (
                        <span className="a-hint">Template for any role</span>
                      ) : r.jobs.length ? (
                        r.jobs.join(", ")
                      ) : (
                        <span className="a-hint">No roles</span>
                      )}
                    </td>
                    <td>
                      <span className="a-pill" data-tone={r.status === "active" ? "ok" : undefined}>
                        {r.template ? (r.status === "active" ? "Published" : "Unpublished") : r.status === "active" ? "Active" : "Archived"}
                      </span>
                    </td>
                    <td className="a-when">{fmtDate(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/forms/new" cta="New form">
            No forms yet. Every role asks the default questions until you attach one.
          </EmptyState>
        )}
      </section>
    </>
  );
}
