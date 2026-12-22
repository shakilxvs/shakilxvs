import type { Metadata } from "next";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { GLOBAL_KEYS, GLOBALS, editableGlobal } from "@/modules/site/globals";
import { dbListRevisions } from "@/modules/site/pages-repo";
import { dbGetStoredGlobals } from "@/modules/site/site-repo";
import { SiteEditor } from "./site-editor";

export const metadata: Metadata = { title: "Site" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/site");
  const stored = await dbGetStoredGlobals(db);
  const revs = await Promise.all(GLOBAL_KEYS.map((k) => dbListRevisions(db, "site", k)));
  return (
    <>
      <PageHead
        title="Site"
        lead="Header menu, footer, contact details, the announcement bar and the error pages. Saving updates the live site."
      />
      <SiteEditor
        globals={GLOBAL_KEYS.map((k, i) => ({
          key: k,
          label: GLOBALS[k].label,
          value: editableGlobal(k, stored[k]),
          custom: stored[k] != null,
          revisions: revs[i].map((r) => ({ id: r.id, note: r.note, at: fmtDate(r.createdAt, true) })),
        }))}
      />
    </>
  );
}
