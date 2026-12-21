import { NextResponse } from "next/server";
import { requireAdmin } from "@/modules/admin/context";
import { auditAdmin } from "@/modules/admin/write";
import { mediaConfig } from "@/modules/media/config";
import { proofDownloadUrl } from "@/modules/payments/proof-file";
import { getSubmission } from "@/modules/payments/queries";

export const dynamic = "force-dynamic";

/**
 * Opens a client's proof file: admin only, logged, and through a signed Cloudinary link that
 * expires in five minutes (the asset itself is private).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireAdmin("/admin/payments");
  const sub = await getSubmission(ctx.db, id);
  if (!sub) return new NextResponse("Not found", { status: 404 });
  const cfg = mediaConfig();
  if (!sub.filePublicId || !sub.fileFormat || !cfg.apiKey || !cfg.apiSecret) {
    return new NextResponse("This proof has no stored file.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  await auditAdmin(ctx, "payment.proof_viewed", "invoice", sub.invoiceId, { submissionId: sub.id });
  const url = proofDownloadUrl({ cloud: cfg.cloud, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret, folder: cfg.folder }, { publicId: sub.filePublicId, format: sub.fileFormat });
  return NextResponse.redirect(url, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
