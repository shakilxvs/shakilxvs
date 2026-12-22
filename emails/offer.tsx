import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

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

/** Job offer. The full letter lives behind the link; the email only summarises it. */
export default function Offer({ name, role, startDate, compensation, engagement, respondBy, url }: OfferProps) {
  return (
    <EmailLayout
      preview={`Your offer for ${role} at shakilxvs. Please reply by ${respondBy}.`}
      heading={`${name}, we'd love you to join us`}
      footerNote="You're getting this because you interviewed with shakilxvs."
    >
      <P>
        We&apos;re happy to offer you the <strong>{role}</strong> role at shakilxvs. The full offer letter is ready
        for you to read and accept online.
      </P>
      <Facts
        items={[
          ["Role", role],
          ["Engagement", engagement],
          ["Start date", startDate],
          ["Compensation", compensation],
          ["Reply by", respondBy],
        ]}
      />
      <Cta href={url}>Read your offer</Cta>
      <Small>Questions about the terms? Reply to this email and we&apos;ll set up a call.</Small>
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
