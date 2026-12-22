import { NextResponse } from "next/server";
import { downloadUrl } from "@/modules/work/attachments";
import { attachmentConfig, workContext } from "@/modules/work/context";
import { attachmentForViewer } from "@/modules/work/service";

export const dynamic = "force-dynamic";

/**
 * Opens (or with ?download=1 downloads) a task attachment. Files are private on Cloudinary;
 * after checking the viewer may read the task's business, this redirects to a signed URL that
 * expires in ten minutes. Bytes never pass through the app (Vercel's body limit stays out of it).
 */
export async function GET(request: Request, ctx: RouteContext<"/api/work/attachments/[id]">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found", { status: 404 });
  const a = await workContext("/hub/work");
  const file = await attachmentForViewer(a, id);
  const cfg = attachmentConfig();
  if (!file || !cfg) return new NextResponse("Not found", { status: 404 });
  const download = new URL(request.url).searchParams.get("download") === "1";
  const url = downloadUrl(cfg, { publicId: file.cloudinaryPublicId, resourceType: file.resourceType, format: file.format }, { attachment: download, ttlSec: 600 });
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
