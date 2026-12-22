import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHero } from "@/components/ui/page-hero";
import { contentFromDb } from "@/modules/content/source";
import { requestLinkMatches } from "@/modules/showcase/request-link";
import { getStrings } from "@/modules/site/site-queries";
import { RequestForm } from "./request-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getStrings())["testimonial_request.title"], robots: { index: false, follow: false } };
}

/**
 * The private "ask a client for a testimonial" page. Only the owner's current link opens it
 * (site editor → Testimonials → Request link); anything else is a 404. What a client sends stays
 * hidden until the owner approves it.
 */
export default async function Page({ params }: PageProps<"/testimonial/[token]">) {
  const { token } = await params;
  if (!contentFromDb() || !(await requestLinkMatches(token))) notFound();
  const t = await getStrings();
  return (
    <>
      <PageHero id="tr-h" title={t["testimonial_request.title"]} lead={t["testimonial_request.lead"]} />
      <section className="bgp" style={{ padding: "0 0 clamp(88px, 10vw, 140px)" }}>
        <div className="w">
          <RequestForm
            token={token}
            labels={{
              quote: t["testimonial_request.quote"],
              consent: t["testimonial_request.consent"],
              send: t["testimonial_request.send"],
              thanksTitle: t["testimonial_request.thanks_title"],
              thanksText: t["testimonial_request.thanks_text"],
              name: t["form.common.name"],
              email: t["form.common.email"],
              neverShown: t["testimonial_request.never_shown"],
              role: t["testimonial_request.role"],
              company: t["testimonial_request.company"],
              rating: t["testimonial_request.rating"],
              optional: t["testimonial_request.optional"],
              ratingNone: t["testimonial_request.rating_none"],
              ratingN: t["testimonial_request.rating_n"],
              sending: t["testimonial_request.sending"],
            }}
          />
        </div>
      </section>
    </>
  );
}
