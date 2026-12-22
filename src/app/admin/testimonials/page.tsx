import type { Metadata } from "next";
import { TestimonialsManager } from "@/components/admin/cms/testimonials-manager";
import { PageHead } from "@/components/admin/ui";
import { siteUrl } from "@/lib/site-url";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetTestimonialLink, adminTestimonialRows } from "@/modules/showcase/admin";

export const metadata: Metadata = { title: "Testimonials" };

/** The same manager as the site editor's Testimonials panel, at full width. */
export default async function Page() {
  const { db } = await requireAdmin("/admin/testimonials");
  const [rows, link] = await Promise.all([adminTestimonialRows(db), adminGetTestimonialLink(db)]);
  return (
    <>
      <PageHead
        title="Testimonials"
        lead="What clients said about working with you. Add one a client gave you, or send the request link and approve what comes back. The Testimonial section on any page shows the published ones."
      />
      <section className="a-card" aria-label="Testimonials" style={{ maxWidth: 880 }}>
        <div className="a-card-b">
          <TestimonialsManager rows={rows} link={link} origin={siteUrl()} />
        </div>
      </section>
    </>
  );
}
