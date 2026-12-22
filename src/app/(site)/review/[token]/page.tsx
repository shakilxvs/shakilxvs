import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHero } from "@/components/ui/page-hero";
import { reviewLabels } from "@/components/reviews/labels";
import { ReviewForm } from "@/components/reviews/review-form";
import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { mediaConfig } from "@/modules/media/config";
import { findReviewRequest } from "@/modules/reviews/requests";
import { getStrings } from "@/modules/site/site-queries";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getStrings())["review.title"], robots: { index: false, follow: false } };
}

/**
 * A client's personal review link, sent from their record in Admin → Clients. It works once and
 * for 60 days; used, revoked or expired links say so, and anything else is a 404. The form is
 * prefilled from the client record. What they send waits in Testimonials for the owner.
 */
export default async function Page({ params }: PageProps<"/review/[token]">) {
  const { token } = await params;
  if (!contentFromDb()) notFound();
  const found = await findReviewRequest(getDb(), token);
  if (!found) notFound();
  const t = await getStrings();
  const L = reviewLabels(t);
  const closed = found.state !== "open";
  return (
    <>
      <PageHero
        id="rv-h"
        title={found.state === "submitted" ? L.thanksTitle : closed ? t["review.closed_title"] : t["review.title"]}
        lead={found.state === "submitted" ? L.thanksText : closed ? t["review.closed_text"] : t["review.lead"]}
      />
      <section className="bgp" style={{ padding: "0 0 clamp(88px, 10vw, 140px)" }}>
        <div className="w">
          {closed ? null : (
            <ReviewForm
              source={{ mode: "link", token }}
              defaults={{ name: found.client.name, company: found.client.company }}
              uploads={mediaConfig().uploads}
              labels={L}
              headingId="rv-h"
            />
          )}
        </div>
      </section>
    </>
  );
}
