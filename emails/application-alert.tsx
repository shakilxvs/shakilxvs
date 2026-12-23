import { Link, Section, Text } from "@react-email/components";
import { Fragment } from "react";
import { brand } from "./_components/brand";
import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

/** One answer as the admin reads it: text, or links (a URL answer, or uploaded files that open in admin). */
export type AlertAnswer = { label: string; value?: string; links?: { text: string; href: string }[] };

export type ApplicationAlertProps = {
  /** The role's title, or "General application". */
  role: string;
  general?: boolean;
  name: string;
  email: string;
  phone?: string;
  location?: string;
  reference: string;
  answers: AlertAnswer[];
  /** Uploaded files open through admin, so the reader may be asked to sign in. */
  hasFiles?: boolean;
  adminUrl: string;
};

/** Editable words (Email → Templates). Placeholders: {name}, {role}, {reference}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "New application: {name} for {role} [{reference}]" },
    subject_general: { label: "Subject (general application)", default: "New general application: {name} [{reference}]" },
    preview: { label: "Preview line", default: "{name} applied for {role}." },
    preview_general: { label: "Preview line (general application)", default: "{name} sent a general application." },
    heading: { label: "Heading", default: "New application: {role}" },
    heading_general: { label: "Heading (general application)", default: "New general application" },
    label_role: { label: "Label: role", default: "Role" },
    label_from: { label: "Label: applicant", default: "From" },
    label_email: { label: "Label: email", default: "Email" },
    label_phone: { label: "Label: phone", default: "Phone" },
    label_location: { label: "Label: location", default: "Location" },
    label_reference: { label: "Label: reference", default: "Reference" },
    answers_heading: { label: "Answers heading", default: "Their answers" },
    no_answers: { label: "When there are no other answers", default: "No other answers.", multiline: true },
    files_note: { label: "Note under file links", default: "Files are private: they open in admin, so you may be asked to sign in.", multiline: true },
    button: { label: "Button", default: "Open the application" },
    footer_note: { label: "Footer note", default: "Admin alert. Reply to this email to answer the applicant directly." },
  },
  ["name", "role", "reference"],
);

/** The applicant's answers, label above value, so long answers stay readable on a phone. */
function Answers({ items }: { items: AlertAnswer[] }) {
  return (
    <Section style={{ margin: "0 0 12px" }}>
      {items.map((a, i) => (
        <Fragment key={`${a.label}-${i}`}>
          <Text className="sx-muted" style={{ margin: "0 0 2px", color: brand.muted, fontSize: "13px", lineHeight: "20px" }}>
            {a.label}
          </Text>
          <Text className="sx-ink" style={{ margin: "0 0 14px", color: brand.ink, fontSize: "15px", lineHeight: "24px", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
            {a.links?.length
              ? a.links.map((l, j) => (
                  <Fragment key={l.href}>
                    {j > 0 ? <br /> : null}
                    <Link href={l.href} className="sx-link" style={{ color: brand.violet, wordBreak: "break-all" }}>
                      {l.text}
                    </Link>
                  </Fragment>
                ))
              : a.value}
          </Text>
        </Fragment>
      ))}
    </Section>
  );
}

/** To the admin inbox when someone applies (a role or a general application). Reply-to is set to the applicant. */
export default function ApplicationAlert(props: ApplicationAlertProps) {
  const { role, general, name, email, phone, location, reference, answers, hasFiles, adminUrl } = props;
  const t = copyFor("application-alert", TEXT);
  const v = { name, role, reference };
  return (
    <EmailLayout illustration={"applicant"} preview={t(general ? "preview_general" : "preview", v)} heading={t(general ? "heading_general" : "heading", v)} footerNote={t("footer_note", v)}>
      <Facts
        items={[
          [t("label_role"), role],
          [t("label_from"), name],
          [t("label_email"), email],
          [t("label_phone"), phone],
          [t("label_location"), location],
          [t("label_reference"), reference],
        ]}
      />
      <Text className="sx-ink" style={{ margin: "0 0 10px", color: brand.ink, fontSize: "16px", lineHeight: "26px", fontWeight: 600 }}>
        {t("answers_heading", v)}
      </Text>
      {answers.length ? <Answers items={answers} /> : paragraphs(t("no_answers", v)).map((p, i) => <P key={i}>{p}</P>)}
      {hasFiles ? paragraphs(t("files_note", v)).map((p, i) => <Small key={i}>{p}</Small>) : null}
      <Cta href={adminUrl}>{t("button", v)}</Cta>
    </EmailLayout>
  );
}

ApplicationAlert.PreviewProps = {
  role: "Social Media & Marketing",
  name: "Farhana Akter",
  email: "farhana@example.com",
  phone: "+880 1711 000000",
  location: "Mirpur 10, Dhaka, Bangladesh",
  reference: "AP-1A2B3C4D",
  answers: [
    { label: "Which platform do you know best?", value: "Instagram" },
    { label: "Tools you use", value: "Canva, CapCut, Meta Business Suite" },
    { label: "Expected monthly salary", value: "BDT 45,000" },
    { label: "CV", links: [{ text: "farhana-akter-cv.pdf", href: "https://shakilxvs.com/api/admin/applications/files/preview" }] },
    { label: "Portfolio", links: [{ text: "https://instagram.com/example", href: "https://instagram.com/example" }] },
    { label: "Anything else?", value: "I ran the page for a local bakery and grew it from 2k to 18k followers in a year." },
  ],
  hasFiles: true,
  adminUrl: "https://shakilxvs.com/admin/applications/preview",
} satisfies ApplicationAlertProps;
