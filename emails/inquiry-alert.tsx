import { Cta, EmailLayout, Facts, P, Quote } from "./_components/layout";

export type InquiryAlertProps = {
  name: string;
  email: string;
  company?: string;
  projectType?: string;
  scope?: string;
  budget?: string;
  timeline?: string;
  deadline?: string;
  message?: string;
  adminUrl: string;
};

/** To the admin inbox when a new brief arrives. Reply-to is set to the client by the sender. */
export default function InquiryAlert(props: InquiryAlertProps) {
  const { name, email, company, projectType, scope, budget, timeline, deadline, message, adminUrl } = props;
  return (
    <EmailLayout
      preview={`${name}${company ? ` (${company})` : ""}: ${projectType ?? "new project brief"}`}
      heading="New project brief"
      footerNote="Admin alert. Reply to this email to answer the client directly."
    >
      <Facts
        items={[
          ["From", name],
          ["Email", email],
          ["Company", company],
          ["Project", projectType],
          ["Scope", scope],
          ["Budget", budget],
          ["Timeline", timeline],
          ["Deadline", deadline],
        ]}
      />
      {message ? <Quote>{message}</Quote> : <P>No message was added.</P>}
      <Cta href={adminUrl}>Open in admin</Cta>
    </EmailLayout>
  );
}

InquiryAlert.PreviewProps = {
  name: "Ayesha Rahman",
  email: "ayesha@example.com",
  company: "Northwind",
  projectType: "Web app",
  scope: "Design, Build",
  budget: "$5k–$10k",
  timeline: "Next month",
  deadline: "Before March",
  message: "We need a customer portal for our wholesale clients.\nHappy to share the current spreadsheet flow.",
  adminUrl: "https://shakilxvs.com/admin/inquiries/preview",
} satisfies InquiryAlertProps;
