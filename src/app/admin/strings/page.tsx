import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { dbGetStringOverrides } from "@/modules/site/site-repo";
import { STRING_DEFS } from "@/modules/site/strings";
import { StringsEditor } from "./strings-editor";

export const metadata: Metadata = { title: "Texts" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/strings");
  const overrides = await dbGetStringOverrides(db);
  const rows = Object.entries(STRING_DEFS).map(([key, d]) => ({
    key,
    group: d.group,
    hint: "hint" in d ? (d.hint as string) : undefined,
    def: d.default,
    value: overrides[key] ?? "",
  }));
  return (
    <>
      <PageHead
        title="Texts"
        lead="Buttons, labels and form messages across the site. Leave a field empty to use the built-in text."
      />
      <StringsEditor rows={rows} />
    </>
  );
}
