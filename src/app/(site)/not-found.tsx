import type { Metadata } from "next";
import { NotFoundContent } from "@/components/site/not-found-content";
import { SYSTEM_COPY } from "@/lib/copy/system";
import { getSiteGlobals } from "@/modules/site/site-queries";

/**
 * Tab title from Admin → Site → Error pages. The docs promise generateMetadata only for the root
 * not-found; Next resolves a nested one's metadata the same way (getDefinedMetadata on the
 * not-found module), and the static fallback below is the old title if that ever changes.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { errorPages } = await getSiteGlobals();
  return { title: errorPages.notFound.metaTitle || SYSTEM_COPY.notFound.metaTitle, robots: { index: false } };
}

/** 404 inside the public layout (which already renders the header and footer). */
export default function NotFound() {
  return (
    <div className="bgp">
      <NotFoundContent />
    </div>
  );
}
