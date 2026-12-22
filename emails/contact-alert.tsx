import { Cta, EmailLayout, Facts, Quote } from "./_components/layout";

export type ContactAlertProps = {
  /** The contact route, e.g. "Business partnership". */
  topic: string;
  name: string;
  email: string;
  company?: string;
  facts: { label: string; value: string }[];
  message: string;
  adminUrl: string;
};

/** To the admin inbox when a short contact form arrives. Reply-to is set to the sender. */
export default function ContactAlert({ topic, name, email, company, facts, message, adminUrl }: ContactAlertProps) {
  return (
    <EmailLayout
      preview={`${name}${company ? ` (${company})` : ""}: ${topic}`}
      heading={`New inquiry: ${topic}`}
      footerNote="Admin alert. Reply to this email to answer the sender directly."
    >
      <Facts
        items={[
          ["From", name],
          ["Email", email],
          ["Company", company],
          ...facts.map((f) => [f.label, f.value] as const),
        ]}
      />
      <Quote>{message}</Quote>
      <Cta href={adminUrl}>Open in admin</Cta>
    </EmailLayout>
  );
}

ContactAlert.PreviewProps = {
  topic: "Business partnership",
  name: "Ayesha Rahman",
  email: "ayesha@example.com",
  company: "Northwind",
  facts: [
    { label: "Kind of partnership", value: "Referral" },
    { label: "Company website", value: "https://northwind.example/" },
  ],
  message: "We run a small design agency and often need a build partner for Shopify stores.",
  adminUrl: "https://shakilxvs.com/admin/inquiries/preview",
} satisfies ContactAlertProps;
