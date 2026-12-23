import { requireAdmin } from "@/modules/admin/context";
import { auditAdmin } from "@/modules/admin/write";
import { adminExportContacts, parseContactType, parseKlaviyoFilter } from "@/modules/contacts/admin";
import { contactsCsv } from "@/modules/contacts/csv";

export const dynamic = "force-dynamic";

/**
 * Contacts as CSV with the list's filter (type, Klaviyo hold, search). Admin only and audited: the audit row
 * records the row count and the filter used, never the search text or any address.
 */
export async function GET(req: Request) {
  const ctx = await requireAdmin("/admin/contacts");
  const sp = new URL(req.url).searchParams;
  const type = parseContactType(sp.get("type"));
  const klaviyo = parseKlaviyoFilter(sp.get("klaviyo"));
  const q = sp.get("q")?.trim().slice(0, 80) ?? "";
  const rows = await adminExportContacts(ctx.db, { type, q, klaviyo });
  await auditAdmin(ctx, "contact.export", "contact", "-", { rows: rows.length, type: type ?? "all", klaviyo: klaviyo ?? "any", searched: Boolean(q) });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(contactsCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="contacts-${type ?? "all"}-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
