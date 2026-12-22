import { NextResponse } from "next/server";
import { legacyProjectTarget } from "@/lib/legacy-redirects";
import { getProject } from "@/modules/projects";

/** Legacy case-study URLs: 301 to the live case study, or to /work while it is unpublished. */
export async function GET(req: Request, ctx: RouteContext<"/projects/[slug]">) {
  const { slug } = await ctx.params;
  const project = await getProject(slug);
  return NextResponse.redirect(new URL(legacyProjectTarget(slug, !!project), req.url), 301);
}
