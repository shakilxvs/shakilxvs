import { APPLICATION_STAGES, type ApplicationStage } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { auditAdmin } from "@/modules/admin/write";
import { adminExportApplications, type ApplicationFilter } from "@/modules/recruitment/applications-admin";
import { applicationsCsv } from "@/modules/recruitment/applications-csv";

export const dynamic = "force-dynamic";

/**
 * Applications with every answer as CSV (same filters as the list: role, stage, search).
 * Admin only and audited. Applicants' details never reach the server logs: the audit entry
 * records only the row count and which filters were used, not the search text.
 */
export async function GET(req: Request) {
  const ctx = await requireAdmin("/admin/applications");
  const sp = new URL(req.url).searchParams;
  const job = sp.get("job") ?? "";
  const stageParam = sp.get("stage") ?? "";
  const stage = APPLICATION_STAGES.includes(stageParam as ApplicationStage) ? (stageParam as ApplicationStage) : undefined;
  const q = sp.get("q")?.slice(0, 80) ?? "";
  const filter: ApplicationFilter = { q, stage, ...(job === "general" ? { general: true } : job ? { jobId: job } : {}) };
  const rows = await adminExportApplications(ctx.db, filter);
  await auditAdmin(ctx, "application.export", "application", "-", {
    rows: rows.length,
    job: job || "all",
    stage: stage ?? "all",
    searched: Boolean(q),
  });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(applicationsCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="applications-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
