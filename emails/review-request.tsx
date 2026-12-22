import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, P, RawLink, Small } from "./_components/layout";

export type ReviewRequestProps = {
  name?: string;
  company?: string;
  senderName: string;
  url: string;
  /** The day the link stops working, e.g. "21 Feb 2027". */
  expiresOn: string;
  /** How many reminders this is (0 or absent: the first ask). */
  reminder?: number;
};

/** Editable words (Email → Templates). Placeholders: {name}, {company}, {sender}, {expires}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "{sender} would love your review of working with shakilxvs" },
    subject_reminder: { label: "Subject (reminder)", default: "A quick reminder: your review for shakilxvs" },
    preview: { label: "Preview line", default: "A few honest sentences about working together. It takes two minutes." },
    heading: { label: "Heading", default: "{name}, how was it working with us?" },
    heading_no_name: { label: "Heading (no name)", default: "How was it working with us?", hint: "When we don't know their name." },
    heading_reminder: { label: "Heading (reminder)", default: "Still have two minutes for a review?" },
    intro: {
      label: "First paragraph",
      default:
        "Thank you for working with shakilxvs. Would you share a few honest sentences about the work and what it was like? It helps the next client decide, and it helps us get better.\n\nRate us, write a line or two, and choose whether we may show it on our website. Nothing goes public until we have approved it.",
      hint: "Leave a blank line between paragraphs.",
      multiline: true,
    },
    intro_reminder: {
      label: "First paragraph (reminder)",
      default: "A gentle nudge in case this got buried. Your personal review link is below; it only takes a couple of minutes.",
      multiline: true,
    },
    label_company: { label: "Label: company", default: "Company" },
    label_expires: { label: "Label: link works until", default: "Link works until" },
    button: { label: "Button", default: "Leave a review" },
    small: {
      label: "Small print",
      default: "This link is just for you and works once. Signed in to your client portal? You can leave the review there too.",
      multiline: true,
    },
    footer_note: { label: "Why they got it", default: "You're getting this because you're a shakilxvs client and {sender} asked for your review." },
  },
  ["name", "company", "sender", "expires"],
);

/** The owner asks a client for a review: a personal, single-use link (60 days). Also the reminder. */
export default function ReviewRequest({ name, company, senderName, url, expiresOn, reminder }: ReviewRequestProps) {
  const t = copyFor("review-request", TEXT);
  const v = { name: name ?? "", company: company ?? "", sender: senderName, expires: expiresOn };
  const heading = reminder ? t("heading_reminder", v) : t(name ? "heading" : "heading_no_name", v);
  return (
    <EmailLayout illustration={"review"} preview={t("preview", v)} heading={heading} footerNote={t("footer_note", v)}>
      {paragraphs(t(reminder ? "intro_reminder" : "intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_company"), company],
          [t("label_expires"), expiresOn],
        ]}
      />
      <Cta href={url}>{t("button", v)}</Cta>
      <RawLink href={url} />
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

ReviewRequest.PreviewProps = {
  name: "Nadia",
  company: "Waypoint Dentistry",
  senderName: "Shakil Ahmed",
  url: "https://shakilxvs.com/review/preview-token",
  expiresOn: "21 Feb 2027",
} satisfies ReviewRequestProps;
