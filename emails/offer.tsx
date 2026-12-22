import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, Highlight, P, Small } from "./_components/layout";

export type OfferProps = {
  name: string;
  role: string;
  startDate?: string;
  /** Pre-formatted, e.g. "BDT 80,000 / month". */
  compensation?: string;
  engagement?: string;
  respondBy: string;
  url: string;
};

/** Editable words (Email → Templates). Placeholders: {name}, {role}, {respond_by}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Your offer: {role} at shakilxvs" },
    preview: { label: "Preview line", default: "Your offer for {role} at shakilxvs. Please reply by {respond_by}." },
    heading: { label: "Heading", default: "{name}, we'd love you to join us" },
    intro_before: { label: "First paragraph, before the role", default: "We're happy to offer you the", hint: "The role follows in bold." },
    intro_after: {
      label: "First paragraph, after the role",
      default: "role at shakilxvs. The full offer letter is ready for you to read and accept online.",
      hint: "Follows the role after a space.",
    },
    label_role: { label: "Label: role", default: "Role" },
    label_engagement: { label: "Label: engagement", default: "Engagement" },
    label_start: { label: "Label: start date", default: "Start date" },
    label_compensation: { label: "Label: compensation", default: "Compensation" },
    label_reply_by: { label: "Label: reply by", default: "Reply by" },
    button: { label: "Button", default: "Read your offer" },
    small: { label: "Small print", default: "Questions about the terms? Reply to this email and we'll set up a call.", multiline: true },
    footer_note: { label: "Why they got it", default: "You're getting this because you interviewed with shakilxvs." },
  },
  ["name", "role", "respond_by"],
);

/** Job offer. The full letter lives behind the link; the email only summarises it. */
export default function Offer({ name, role, startDate, compensation, engagement, respondBy, url }: OfferProps) {
  const t = copyFor("offer", TEXT);
  const v = { name, role, respond_by: respondBy };
  return (
    <EmailLayout illustration={"offer"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      <P>
        {t("intro_before", v)} <strong>{role}</strong> {t("intro_after", v)}
      </P>
      <Facts
        items={[
          [t("label_role"), role],
          [t("label_engagement"), engagement],
          [t("label_start"), startDate],
          [t("label_compensation"), compensation],
        ]}
      />
      {respondBy ? <Highlight label={t("label_reply_by")} value={respondBy} /> : null}
      <Cta href={url}>{t("button", v)}</Cta>
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

Offer.PreviewProps = {
  name: "Nusrat",
  role: "Product designer",
  startDate: "1 Feb 2027",
  compensation: "BDT 80,000 / month",
  engagement: "Full-time, remote",
  respondBy: "15 Jan 2027",
  url: "https://shakilxvs.com/hub/offer?token=preview-token",
} satisfies OfferProps;
