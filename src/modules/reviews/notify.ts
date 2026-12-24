import "server-only";
import { ownerAlertRecipients } from "@/modules/email/alert-recipient";
import { siteUrl } from "@/lib/site-url";
import { sendEmail } from "@/modules/email";

/**
 * "A client sent a review" to every admin address, reply-to the client. Never throws: a mail
 * problem must not undo a stored review. Failures log counts only, never addresses.
 */
export async function notifyReviewReceived(r: {
  client: { name: string; company: string; email: string };
  name: string;
  rating: number;
  quote: string;
  publicConsent: boolean;
  via: "link" | "portal";
  testimonialId: string;
}) {
  const jobs = (await ownerAlertRecipients()).map((to) =>
    sendEmail({
      template: "review-alert",
      to,
      replyTo: r.client.email,
      props: {
        clientName: r.client.name,
        company: r.client.company || undefined,
        name: r.name,
        rating: r.rating,
        quote: r.quote,
        publicConsent: r.publicConsent,
        via: r.via,
        adminUrl: `${siteUrl()}/admin/testimonials`,
      },
      tags: { testimonial: r.testimonialId },
    }),
  );
  const results = await Promise.allSettled(jobs);
  const failed = results.filter((x) => x.status === "rejected").length;
  if (failed) console.error(JSON.stringify({ event: "review.alert_failed", failed, total: jobs.length }));
}
