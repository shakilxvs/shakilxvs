import { copyFor, defineCopy } from "./_components/copy";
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

/** Editable words (Email → Templates). Placeholders: {topic}, {topic_lower}, {name}, {company}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "New {topic_lower}: {name} ({company})", hint: "{topic_lower} is the topic in lower case." },
    subject_no_company: { label: "Subject (no company)", default: "New {topic_lower}: {name}", hint: "When the sender gave no company." },
    preview: { label: "Preview line", default: "{name} ({company}): {topic}" },
    preview_no_company: { label: "Preview line (no company)", default: "{name}: {topic}" },
    heading: { label: "Heading", default: "New inquiry: {topic}" },
    label_from: { label: "Label: sender", default: "From" },
    label_email: { label: "Label: email", default: "Email" },
    label_company: { label: "Label: company", default: "Company" },
    button: { label: "Button", default: "Open in admin" },
    footer_note: { label: "Footer note", default: "Admin alert. Reply to this email to answer the sender directly." },
  },
  ["topic", "topic_lower", "name", "company"],
);

/** To the admin inbox when a short contact form arrives. Reply-to is set to the sender. */
export default function ContactAlert({ topic, name, email, company, facts, message, adminUrl }: ContactAlertProps) {
  const t = copyFor("contact-alert", TEXT);
  const v = { topic, topic_lower: topic.toLowerCase(), name, company: company ?? "" };
  return (
    <EmailLayout illustration={"inquiry"} preview={t(company ? "preview" : "preview_no_company", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      <Facts
        items={[
          [t("label_from"), name],
          [t("label_email"), email],
          [t("label_company"), company],
          ...facts.map((f) => [f.label, f.value] as const),
        ]}
      />
      <Quote>{message}</Quote>
      <Cta href={adminUrl}>{t("button", v)}</Cta>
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
