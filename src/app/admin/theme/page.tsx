import type { Metadata } from "next";
import { headers } from "next/headers";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { dbListRevisions } from "@/modules/site/pages-repo";
import { dbGetStoredGlobals } from "@/modules/site/site-repo";
import { resolveTheme } from "@/modules/site/theme";
import { THEME_FONT_FACES } from "@/modules/site/theme-fonts";
import { ThemeEditor } from "./theme-editor";

export const metadata: Metadata = { title: "Theme" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/theme");
  const [stored, revs] = await Promise.all([dbGetStoredGlobals(db), dbListRevisions(db, "site", "theme")]);
  return (
    <>
      {/* Every curated family, so the live preview can show any choice. */}
      <style nonce={(await headers()).get("x-nonce") ?? undefined} dangerouslySetInnerHTML={{ __html: Object.values(THEME_FONT_FACES).join("") }} />
      <PageHead title="Theme" lead="Colours, fonts, heading sizes and corner radius for the public site. Saving updates every page." />
      <ThemeEditor
        version={revs[0]?.id ?? "default"}
        initial={resolveTheme(stored.theme)}
        custom={stored.theme != null}
        revisions={revs.map((r) => ({ id: r.id, note: r.note, at: fmtDate(r.createdAt, true) }))}
      />
    </>
  );
}
