import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { EmailLayout, Facts, Highlight, P, Small } from "./_components/layout";

export type ApplicationReceivedProps = {
  name: string;
  role: string;
  reference?: string;
};

/** Editable words (Email → Templates). Placeholders: {name}, {role}, {reference}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Application received: {role} [{reference}]" },
    subject_no_reference: { label: "Subject (no reference)", default: "Application received: {role}", hint: "When the application has no reference." },
    preview: { label: "Preview line", default: "We received your application for {role}." },
    heading: { label: "Heading", default: "Thanks for applying, {name}" },
    intro_before: { label: "First paragraph, before the role", default: "We received your application for", hint: "The role follows in bold." },
    intro_after: {
      label: "First paragraph, after the role",
      default: ". Someone on the team reviews every application, and we'll write to you either way, usually within 10 working days.",
      hint: "Follows the role directly.",
    },
    label_role: { label: "Label: role", default: "Role" },
    label_reference: { label: "Label: reference", default: "Reference" },
    small: { label: "Small print", default: "To add or correct anything, reply to this email and keep the reference in the subject.", multiline: true },
    footer_note: { label: "Why they got it", default: "You're getting this because you applied on shakilxvs.com/careers." },
  },
  ["name", "role", "reference"],
);

/** To a candidate after they apply on the careers page. */
export default function ApplicationReceived({ name, role, reference }: ApplicationReceivedProps) {
  const t = copyFor("application-received", TEXT);
  const v = { name, role, reference: reference ?? "" };
  return (
    <EmailLayout illustration={"applied"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      <P>
        {t("intro_before", v)} <strong>{role}</strong>
        {t("intro_after", v)}
      </P>
      <Facts items={[[t("label_role"), role]]} />
      {reference ? <Highlight label={t("label_reference")} value={reference} /> : null}
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

ApplicationReceived.PreviewProps = {
  name: "Nusrat",
  role: "Product designer",
  reference: "APP-2026-0142",
} satisfies ApplicationReceivedProps;
