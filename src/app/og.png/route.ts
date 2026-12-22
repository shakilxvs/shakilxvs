import { shareCardResponse } from "@/lib/seo/share-card";

// The site-wide share card at a fixed address, for pages without their own opengraph-image
// (index, legal and CMS pages). A page that sets openGraph replaces the parent's file-based
// image instead of inheriting it, so pageMetadata() points at this one by default. Static, and
// rebuilt when the settings change (the card's text and image are edited in Admin → Settings).
export const dynamic = "force-static";

export function GET() {
  return shareCardResponse();
}
