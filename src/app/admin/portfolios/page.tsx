import type { Metadata } from "next";
import { EmptyState, PageHead, StatusPill, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { disablePortfolio, enablePortfolio, renamePortfolio } from "@/modules/portfolio/admin-actions";
import { listPortfoliosForAdmin } from "@/modules/portfolio/queries";
import { portfolioUrl } from "@/modules/portfolio/urls";
import { RowActions } from "./row-actions";

export const metadata: Metadata = { title: "Portfolios" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/portfolios");
  const rows = await listPortfoliosForAdmin(db);
  return (
    <>
      <PageHead title="Portfolios" lead="Team members' own pages at name.shakilxvs.com. Members edit and publish them in the team hub; you can rename one or turn it off." />
      <section className="a-card" aria-label="Portfolios">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Page</th>
                  <th>Status</th>
                  <th className="a-num-col">Views (30 days)</th>
                  <th>Updated</th>
                  <th>Moderation</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      {r.published && !r.disabledAt ? (
                        <a href={portfolioUrl(r.username)} target="_blank" rel="noopener noreferrer">
                          {r.username}.shakilxvs.com
                        </a>
                      ) : (
                        <span>{r.username}.shakilxvs.com</span>
                      )}
                      <span className="a-sub">
                        {r.name} ({r.email})
                      </span>
                    </td>
                    <td>
                      {r.disabledAt ? (
                        <>
                          <StatusPill status="rejected" label="Turned off" />
                          {r.disabledReason ? <span className="a-sub">{r.disabledReason}</span> : null}
                        </>
                      ) : (
                        <StatusPill status={r.published ? "published" : "draft"} />
                      )}
                    </td>
                    <td className="a-num-col">{r.views}</td>
                    <td className="a-when">{fmtDate(r.updatedAt)}</td>
                    <td>
                      <RowActions
                        username={r.username}
                        disabled={Boolean(r.disabledAt)}
                        rename={renamePortfolio.bind(null, r.id)}
                        disable={disablePortfolio.bind(null, r.id)}
                        enable={enablePortfolio.bind(null, r.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="card">No portfolios yet. Team members set theirs up in the hub under My portfolio.</EmptyState>
        )}
      </section>
    </>
  );
}
