import { requireAdmin } from "@/modules/admin/context";
import { auditAdmin } from "@/modules/admin/write";
import { AUDIT_EXPORT_MAX, auditCsv, exportAudit, parseAuditFilters } from "@/modules/audit/queries";

export const dynamic = "force-dynamic";

/** The audit log as CSV, with the same filters as /admin/audit. Admin only; the export itself is logged. */
export async function GET(req: Request) {
  const ctx = await requireAdmin("/admin/audit");
  const filters = parseAuditFilters(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await exportAudit(ctx.db, filters);
  await auditAdmin(ctx, "audit.export", "audit_log", "-", { rows: rows.length, capped: rows.length >= AUDIT_EXPORT_MAX, ...filters });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(`\uFEFF${auditCsv(rows)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-log-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
