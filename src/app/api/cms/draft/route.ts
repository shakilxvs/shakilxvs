import { draftMode } from "next/headers";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/modules/admin/context";
import { pagePath, SLUG_PATTERN } from "@/modules/site/slugs";

export const dynamic = "force-dynamic";

/**
 * Admin-only: turns on Next draft mode and opens the page, which then shows its unpublished
 * draft (the page also re-checks the admin session, so a leaked cookie shows nothing).
 */
export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  await requireAdmin(`/api/cms/draft?slug=${encodeURIComponent(slug)}`);
  if (!SLUG_PATTERN.test(slug)) return NextResponse.json({ error: "Unknown page." }, { status: 400 });
  (await draftMode()).enable();
  return NextResponse.redirect(new URL(pagePath(slug), req.url), { headers: { "Cache-Control": "no-store" } });
}
