import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { applicationFiles } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { auditAdmin } from "@/modules/admin/write";
import { mediaConfig } from "@/modules/media/config";
import { privateDownloadUrl } from "@/modules/recruitment/uploads";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Opens an applicant's private file (CV, portfolio). Admin only: checks the role, logs the view,
 * then redirects to a Cloudinary download link that stops working after five minutes. The file
 * itself is stored as `authenticated`, so it has no public URL.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireAdmin("/admin/applications");
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const [file] = await ctx.db.select().from(applicationFiles).where(eq(applicationFiles.id, id)).limit(1);
  if (!file) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const cfg = mediaConfig();
  if (!cfg.apiKey || !cfg.apiSecret) {
    return NextResponse.json({ error: "Cloudinary keys are not configured, so private files can't be opened." }, { status: 503 });
  }
  await auditAdmin(ctx, "application.file_view", "application", file.applicationId, { file: file.id });
  const url = privateDownloadUrl({ cloud: cfg.cloud, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret }, file);
  return NextResponse.redirect(url, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
