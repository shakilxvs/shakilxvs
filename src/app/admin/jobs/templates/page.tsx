import type { Metadata } from "next";
import Link from "next/link";
import { DeletedNote, EmptyState, PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminListTemplates } from "@/modules/recruitment/applications-admin";
import "../careers.css";

export const metadata: Metadata = { title: "Form templates" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { db } = await requireAdmin("/admin/jobs/templates");
  const rows = await adminListTemplates(db);
  return (
    <>
      <PageHead
        title="Form templates"
        lead="Application forms you can reuse. Published templates appear under Start from on every role's Application form tab; the role gets its own copy to change."
      >
        <Link className="btn bs a-btn" href="/admin/jobs">
          Back to roles
        </Link>
        <Link className="btn bp a-btn" href="/admin/jobs/templates/new">
          New template
        </Link>
      </PageHead>
      <DeletedNote show={sp.deleted === "1"} />
      <section className="a-card" aria-label="Templates">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Template</th>
                  <th>Questions</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/jobs/templates/${r.id}`}>{r.name}</Link>
                      {r.description ? <span className="a-sub">{r.description}</span> : null}
                    </td>
                    <td>{r.fields}</td>
                    <td>
                      <span className="a-pill" data-tone={r.status === "active" ? "ok" : undefined}>
                        {r.status === "active" ? "Published" : "Unpublished"}
                      </span>
                    </td>
                    <td className="a-when">{fmtDate(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/jobs/templates/new" cta="New template">
            No templates yet. Build one here, or open a role&apos;s Application form tab and choose Save as template.
          </EmptyState>
        )}
      </section>
    </>
  );
}
