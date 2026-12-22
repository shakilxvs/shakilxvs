import { draftMode } from "next/headers";
import { NextResponse } from "next/server";
import { pagePath, SLUG_PATTERN } from "@/modules/site/slugs";

export const dynamic = "force-dynamic";

/** Leaves draft preview and goes back to the live page. Safe for anyone: it only clears a cookie. */
export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  (await draftMode()).disable();
  const to = SLUG_PATTERN.test(slug) ? pagePath(slug) : "/";
  return NextResponse.redirect(new URL(to, req.url), { headers: { "Cache-Control": "no-store" } });
}
