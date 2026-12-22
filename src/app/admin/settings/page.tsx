import type { Metadata } from "next";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { eq } from "drizzle-orm";
import { siteSettings } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { contentFromDb } from "@/modules/content/source";
import { dbGetSettings } from "@/modules/settings/repo";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/settings");
  const [v, [meta]] = await Promise.all([
    dbGetSettings(db),
    db.select({ updatedAt: siteSettings.updatedAt }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1),
  ]);
  return (
    <>
      <PageHead title="Settings" lead="Site-wide switches and facts the public pages read." />
      {contentFromDb() ? null : (
        <p className="a-banner" data-tone="error" style={{ margin: "0 0 16px" }}>
          The public site reads the seed files right now (no database configured), so changes saved here show up once the database is the
          content source.
        </p>
      )}
      <SettingsForm version={meta?.updatedAt.toISOString() ?? "seed"} v={v} updatedAt={meta ? fmtDate(meta.updatedAt, true) : undefined} />
    </>
  );
}
