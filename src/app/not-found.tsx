import type { Metadata } from "next";
import { NotFoundContent } from "@/components/site/not-found-content";
import { SiteTheme } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { SYSTEM_COPY } from "@/lib/copy/system";
import { getSiteGlobals } from "@/modules/site/site-queries";

/** Tab title from Admin → Site → Error pages (the root not-found supports generateMetadata). */
export async function generateMetadata(): Promise<Metadata> {
  const { errorPages } = await getSiteGlobals();
  return { title: errorPages.notFound.metaTitle || SYSTEM_COPY.notFound.metaTitle, robots: { index: false } };
}

/** 404 for paths outside the public site layout (it brings its own header and footer). */
export default function NotFound() {
  return (
    <>
      <SiteTheme />
      <SiteHeader />
      <main id="main" className="bgp">
        <NotFoundContent />
      </main>
      <SiteFooter />
    </>
  );
}
