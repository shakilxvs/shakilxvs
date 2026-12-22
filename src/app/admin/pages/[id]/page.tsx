import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { describeCmsAction, recentAudit } from "@/modules/site/admin-queries";
import { dbGetPage, dbListRevisions } from "@/modules/site/pages-repo";
import { pagePath } from "@/modules/site/slugs";
import { PageEditor } from "./page-editor";

export const metadata: Metadata = { title: "Edit page" };

export default async function Page({ params }: PageProps<"/admin/pages/[id]">) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/pages/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const page = await dbGetPage(db, id);
  if (!page) notFound();
  const [revisions, audit] = await Promise.all([dbListRevisions(db, "page", id), recentAudit(db, "page", id)]);
  return (
    <PageEditor
      // Remount only when the server's draft differs from what the editor holds (restore, discard).
      key={`${page.draft.sections.map((s) => s.id).join(",")}|${JSON.stringify(page.draft).length}`}
      page={{
        id: page.id,
        slug: page.slug,
        path: pagePath(page.slug),
        kind: page.kind as "system" | "custom",
        status: page.status,
        dirty: page.dirty,
        publishedAt: page.publishedAt ? fmtDate(page.publishedAt, true) : null,
        draft: page.draft,
      }}
      revisions={revisions.map((r) => ({ id: r.id, note: r.note, at: fmtDate(r.createdAt, true) }))}
      audit={audit.map((a) => ({ id: a.id, what: describeCmsAction(a.action), at: fmtDate(a.createdAt, true) }))}
    />
  );
}
