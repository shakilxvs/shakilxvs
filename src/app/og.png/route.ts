import { renderOg } from "@/lib/seo/og";
import { DEFAULT_OG } from "@/lib/seo/metadata";

// The site-wide share card at a fixed address, for pages without their own opengraph-image
// (index, legal and CMS pages). A page that sets openGraph replaces the parent's file-based
// image instead of inheriting it, so pageMetadata() points at this one by default.
export const dynamic = "force-static";

export function GET() {
  return renderOg({ title: DEFAULT_OG.title, kicker: DEFAULT_OG.kicker });
}
