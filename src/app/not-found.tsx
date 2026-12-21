import Link from "next/link";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="sec bgp">
        <div className="w flex flex-col items-start gap-6">
          <h1 className="h2">Coming soon</h1>
          <p className="lead">This page is not built yet, or it has moved.</p>
          <Link href="/" className="btn bs">
            Back home
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
