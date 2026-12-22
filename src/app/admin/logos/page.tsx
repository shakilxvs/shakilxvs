import type { Metadata } from "next";
import Link from "next/link";
import { Reorder } from "@/components/admin/reorder";
import { DeletedNote, EmptyState, PageHead, StatusPill } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { isSamplePath } from "@/modules/media/samples";
import { dbGetSettings } from "@/modules/settings/repo";
import { adminListLogos } from "@/modules/showcase/admin";
import { moveLogo, toggleLogo } from "@/modules/showcase/admin-actions";

export const metadata: Metadata = { title: "Logos" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { db } = await requireAdmin("/admin/logos");
  const [rows, settings] = await Promise.all([adminListLogos(db), dbGetSettings(db)]);
  return (
    <>
      <PageHead
        title="Logos"
        lead={
          <>
            The “Worked with” strip on the home, about and work pages, in this order. Add only real clients: upload their logo, or leave it out to show the name as a text
            mark. The whole strip is{" "}
            <strong>{settings.showClientLogos ? "on" : "off"}</strong> (switch it and edit its heading in <Link href="/admin/settings">Settings</Link>). Where it appears, and
            in what order, is set per page in <Link href="/admin/pages">Pages</Link> (the “Logo strip” section).
          </>
        }
      >
        <Link className="btn bp a-btn" href="/admin/logos/new">
          New mark
        </Link>
      </PageHead>
      <DeletedNote show={sp.deleted === "1"} />
      <section className="a-card" aria-label="Client marks">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-num-col">Order</th>
                  <th>Client</th>
                  <th>Mark</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Show or hide</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id}>
                    <td className="a-num-col">
                      <Reorder label={r.name} first={i === 0} last={i === rows.length - 1} move={moveLogo.bind(null, r.id)} />
                    </td>
                    <td>
                      <Link href={`/admin/logos/${r.id}`}>{r.name}</Link>
                      {r.href ? <span className="a-sub">{r.href}</span> : null}
                    </td>
                    <td>{r.logo ? "Logo" : "Text mark"}</td>
                    <td>
                      {isSamplePath(r.logo?.path) ? (
                        <StatusPill status="draft" label="Sample, never shown" />
                      ) : (
                        <StatusPill status={r.visible ? "published" : "draft"} label={r.visible ? "Shown" : "Hidden"} />
                      )}
                    </td>
                    <td>
                      {isSamplePath(r.logo?.path) ? null : (
                        <form action={toggleLogo.bind(null, r.id)}>
                          <button type="submit" className="btn bs a-btn">
                            {r.visible ? "Hide" : "Show"}
                            <span className="sr-only"> {r.name}</span>
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/logos/new" cta="New mark">
            No client marks yet.
          </EmptyState>
        )}
      </section>
    </>
  );
}
