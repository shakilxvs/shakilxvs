import { copyFor, defineCopy, paragraphs } from "./_components/copy";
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

/** Editable words (Email → Templates). Placeholders: {name}, {company}, {project}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "New brief: {name} ({company})" },
    subject_no_company: { label: "Subject (no company)", default: "New brief: {name}", hint: "When the client gave no company." },
    preview: { label: "Preview line", default: "{name} ({company}): {project}" },
    preview_no_company: { label: "Preview line (no company)", default: "{name}: {project}" },
    no_project: { label: "Project, when none was picked", default: "new project brief", hint: "Fills {project} when the client picked no project type." },
    heading: { label: "Heading", default: "New project brief" },
    label_from: { label: "Label: sender", default: "From" },
    label_email: { label: "Label: email", default: "Email" },
    label_company: { label: "Label: company", default: "Company" },
    label_project: { label: "Label: project", default: "Project" },
    label_scope: { label: "Label: scope", default: "Scope" },
    label_budget: { label: "Label: budget", default: "Budget" },
    label_timeline: { label: "Label: timeline", default: "Timeline" },
    label_deadline: { label: "Label: deadline", default: "Deadline" },
    no_message: { label: "When there is no message", default: "No message was added.", multiline: true },
    button: { label: "Button", default: "Open in admin" },
    footer_note: { label: "Footer note", default: "Admin alert. Reply to this email to answer the client directly." },
  },
  ["name", "company", "project"],
);

/** To the admin inbox when a new brief arrives. Reply-to is set to the client by the sender. */
export default function InquiryAlert(props: InquiryAlertProps) {
  const { name, email, company, projectType, scope, budget, timeline, deadline, message, adminUrl } = props;
  const t = copyFor("inquiry-alert", TEXT);
  const v = { name, company: company ?? "", project: projectType ?? t("no_project") };
  return (
    <EmailLayout illustration={"inquiry"} preview={t(company ? "preview" : "preview_no_company", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      <Facts
        items={[
          [t("label_from"), name],
          [t("label_email"), email],
          [t("label_company"), company],
          [t("label_project"), projectType],
          [t("label_scope"), scope],
          [t("label_budget"), budget],
          [t("label_timeline"), timeline],
          [t("label_deadline"), deadline],
        ]}
      />
      {message ? (
        <Quote>{message}</Quote>
      ) : (
        paragraphs(t("no_message", v)).map((p, i) => <P key={i}>{p}</P>)
      )}
      <Cta href={adminUrl}>{t("button", v)}</Cta>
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
