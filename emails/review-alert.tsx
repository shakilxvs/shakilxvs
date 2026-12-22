import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, P, Quote } from "./_components/layout";

export type ReviewAlertProps = {
  clientName: string;
  company?: string;
  /** Who they say they are on the review (may differ from the billing name). */
  name: string;
  rating: number;
  quote: string;
  /** Whether they allowed it on the website. */
  publicConsent: boolean;
  /** "link" (the emailed link) or "portal". */
  via: "link" | "portal";
  adminUrl: string;
};

/** Editable words (Email → Templates). Placeholders: {client}, {name}, {rating}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "New review from {client}: {rating} of 5" },
    preview: { label: "Preview line", default: "{name} sent a review. It waits in Testimonials for you to approve." },
    heading: { label: "Heading", default: "{client} sent a review" },
    intro: {
      label: "First paragraph",
      default: "It is waiting in Admin → Testimonials. Nothing goes on the site until you approve it. Reply to this email to answer them directly.",
      multiline: true,
    },
    label_client: { label: "Label: client", default: "Client" },
    label_name: { label: "Label: name on the review", default: "Name on the review" },
    label_rating: { label: "Label: rating", default: "Rating" },
    rating: { label: "Rating", default: "{rating} of 5" },
    label_public: { label: "Label: may show publicly", default: "Show publicly" },
    public_yes: { label: "Show publicly: yes", default: "Yes" },
    public_no: { label: "Show publicly: no", default: "No, private feedback only" },
    label_via: { label: "Label: sent from", default: "Sent from" },
    via_link: { label: "Sent from: link", default: "Their review link" },
    via_portal: { label: "Sent from: portal", default: "The client portal" },
    button: { label: "Button", default: "Open in Testimonials" },
    footer_note: { label: "Footer note", default: "Admin alert. Approve or decline it in Admin → Testimonials." },
  },
  ["client", "name", "rating"],
);

/** To every admin address when a client sends a review. Reply-to is the client. */
export default function ReviewAlert({ clientName, company, name, rating, quote, publicConsent, via, adminUrl }: ReviewAlertProps) {
  const t = copyFor("review-alert", TEXT);
  const v = { client: company ? `${clientName} (${company})` : clientName, name, rating };
  return (
    <EmailLayout illustration={"review-received"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_client"), v.client],
          [t("label_name"), name],
          [t("label_rating"), t("rating", v)],
          [t("label_public"), t(publicConsent ? "public_yes" : "public_no")],
          [t("label_via"), t(via === "portal" ? "via_portal" : "via_link")],
        ]}
      />
      <Quote>{quote}</Quote>
      <Cta href={adminUrl}>{t("button", v)}</Cta>
    </EmailLayout>
  );
}

ReviewAlert.PreviewProps = {
  clientName: "Nadia Rahman",
  company: "Waypoint Dentistry",
  name: "Nadia Rahman",
  rating: 5,
  quote: "Clear plans, honest timelines and a booking flow our patients actually finish.",
  publicConsent: true,
  via: "link",
  adminUrl: "https://shakilxvs.com/admin/testimonials",
} satisfies ReviewAlertProps;
