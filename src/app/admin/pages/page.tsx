import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHead, StatusPill, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { contentFromDb } from "@/modules/content/source";
import { dbListPages } from "@/modules/site/pages-repo";
import { pagePath } from "@/modules/site/slugs";
import { NewPageForm } from "./new-page-form";

export const metadata: Metadata = { title: "Pages" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/pages");
  const rows = await dbListPages(db);
  const system = rows.filter((r) => r.kind === "system");
  const custom = rows.filter((r) => r.kind === "custom");
  return (
    <>
      <PageHead
        title="Pages"
        lead="Every public page is built from sections. Open a page to edit it in the site editor, with a live preview."
      >
        <Link className="btn bp a-btn" href="/admin/editor">
          Open the site editor
        </Link>
      </PageHead>
      {contentFromDb() ? null : (
        <p className="a-banner" data-tone="error" style={{ margin: "0 0 16px" }}>
          The public site reads the seed files right now (no database configured), so published changes show up once the database is
          the content source.
        </p>
      )}
      <div className="a-stack">
        <PageTable title="Built-in pages" rows={system} />
        <section className="a-card" aria-labelledby="pg-new">
          <div className="a-card-h">
            <h2 id="pg-new">New page</h2>
          </div>
          <NewPageForm />
        </section>
        {custom.length ? <PageTable title="Your pages" rows={custom} /> : <EmptyState icon="page">No custom pages yet. New pages you make in the site editor are listed here.</EmptyState>}
      </div>
    </>
  );
}

function PageTable({ title, rows }: { title: string; rows: Awaited<ReturnType<typeof dbListPages>> }) {
  return (
    <section className="a-card" aria-label={title}>
      <div className="a-card-h">
        <h2>{title}</h2>
      </div>
      <div className="a-tbl-wrap">
        <table className="a-tbl">
          <thead>
            <tr>
              <th>Page</th>
              <th>Address</th>
              <th>Status</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/admin/editor?page=${encodeURIComponent(r.slug)}`}>{r.title}</Link>
                </td>
                <td>{pagePath(r.slug)}</td>
                <td>
                  <StatusPill status={r.status} />
                  {r.dirty && r.status === "published" ? (
                    <>
                      {" "}
                      <StatusPill status="draft" label="Unpublished changes" />
                    </>
                  ) : null}
                </td>
                <td className="a-when">{fmtDate(r.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
