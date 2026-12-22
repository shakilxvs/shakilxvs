import { draftMode } from "next/headers";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/modules/admin/context";
import { pagePath, SLUG_PATTERN } from "@/modules/site/slugs";

export const dynamic = "force-dynamic";

/**
 * Admin-only: turns on Next draft mode and opens the page, which then shows its unpublished
 * draft (the page also re-checks the admin session, so a leaked cookie shows nothing).
 * The site editor's frame starts here too, so the header, footer and theme show their drafts.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const slug = params.get("slug") ?? "";
  await requireAdmin(`/api/cms/draft?slug=${encodeURIComponent(slug)}`);
  if (!SLUG_PATTERN.test(slug)) return NextResponse.json({ error: "Unknown page." }, { status: 400 });
  (await draftMode()).enable();
  // ?view=editor: the site editor's frame, which shows the draft without leaving the preview.
  const to = params.get("view") === "editor" ? `/preview/${slug}` : pagePath(slug);
  return NextResponse.redirect(new URL(to, req.url), { headers: { "Cache-Control": "no-store" } });
}
