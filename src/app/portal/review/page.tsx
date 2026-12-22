import Link from "next/link";
import type { Metadata } from "next";
import { reviewLabels } from "@/components/reviews/labels";
import { ReviewForm } from "@/components/reviews/review-form";
import { env } from "@/env";
import { requireRole } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { siteUrl } from "@/lib/site-url";
import { mediaConfig } from "@/modules/media/config";
import { portalClient } from "@/modules/reviews/portal";
import { clientReviewStatus } from "@/modules/reviews/requests";
import { getStrings } from "@/modules/site/site-queries";

export const metadata: Metadata = { title: "Leave a review", robots: { index: false, follow: false } };

/**
 * The client portal's review form: the same form as the emailed link, prefilled from the client
 * record. Sending it uses up an open review link too. Once sent, the page says it was received.
 */
export default async function Page({ searchParams }: PageProps<"/portal/review">) {
  const session = await requireRole("client", "/portal/review");
  const wanted = (await searchParams).client;
  const db = getDb();
  const client = await portalClient(db, session.user.id, typeof wanted === "string" ? wanted : null);
  const t = await getStrings();
  const L = reviewLabels(t);
  if (!client) {
    return (
      <section className="flex flex-col gap-2">
        <h1 className="h2">{t["review.title"]}</h1>
        <p className="lead">Your account isn&apos;t linked to a client yet. Reply to your invite email and we&apos;ll sort it out.</p>
      </section>
    );
  }
  const status = await clientReviewStatus(db, client.id, { secret: env().authSecret, base: siteUrl() });
  const sent = Boolean(status.review && !status.open);
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <Link href="/portal" className="text-[15px] text-ink2 underline underline-offset-2">
          Back to the portal
        </Link>
        <h1 id="rv-h" className="h2">
          {sent ? L.thanksTitle : t["review.title"]}
        </h1>
        <p className="lead">{sent ? L.thanksText : t["review.lead"]}</p>
      </section>
      {sent ? null : (
        <ReviewForm source={{ mode: "portal", clientId: client.id }} defaults={{ name: client.name, company: client.company }} uploads={mediaConfig().uploads} labels={L} headingId="rv-h" />
      )}
    </div>
  );
}
