import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { EmailLayout, Facts, P, Quote } from "./_components/layout";

/** Editable words (Email → Templates). Placeholders: {name}, {role}, {heading}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Your application for {role} | shakilxvs" },
    preview: { label: "Preview line", default: "{heading}: {role}", hint: "{heading} is the heading for the application's status." },
    heading_reviewing: { label: "Heading: in review", default: "Your application is in review" },
    body_reviewing: { label: "Message: in review", default: "Your application is with the team now. We'll be in touch with next steps.", multiline: true },
    heading_shortlisted: { label: "Heading: shortlisted", default: "You're on the shortlist" },
    body_shortlisted: {
      label: "Message: shortlisted",
      default: "Good news: you're on the shortlist. We'll contact you soon to arrange a conversation.",
      multiline: true,
    },
    heading_on_hold: { label: "Heading: on hold", default: "Your application is on hold" },
    body_on_hold: {
      label: "Message: on hold",
      default: "We've paused hiring for this role for now. Your application stays on file, and we'll write if it reopens.",
      multiline: true,
    },
    heading_rejected: { label: "Heading: not moving forward", default: "An update on your application" },
    body_rejected: {
      label: "Message: not moving forward",
      default: "Thank you for your time and interest. We've decided not to move forward with your application for this role.",
      multiline: true,
    },
    greeting: { label: "Greeting", default: "Hi {name}," },
    label_role: { label: "Label: role", default: "Role" },
    closing: { label: "Closing line", default: "Questions? Reply to this email.", multiline: true },
    closing_rejected: { label: "Closing line: not moving forward", default: "We'd be glad to see you apply again for future roles.", multiline: true },
    footer_note: { label: "Why they got it", default: "You're getting this because you applied on shakilxvs.com/careers." },
  },
  ["name", "role", "heading"],
);

const STATUS_KEYS = {
  reviewing: { heading: "heading_reviewing", body: "body_reviewing" },
  shortlisted: { heading: "heading_shortlisted", body: "body_shortlisted" },
  "on-hold": { heading: "heading_on_hold", body: "body_on_hold" },
  rejected: { heading: "heading_rejected", body: "body_rejected" },
} as const;

export type ApplicationStatus = keyof typeof STATUS_KEYS;

/** A drawing for each status; none for a "no", which should read gently. */
const STATUS_ILLUSTRATION = { reviewing: "reviewing", shortlisted: "shortlisted", "on-hold": "on-hold", rejected: undefined } as const;

export type ApplicationStatusProps = {
  name: string;
  role: string;
  status: ApplicationStatus;
  /** Optional personal note from the reviewer. */
  note?: string;
};

export default function ApplicationStatusUpdate({ name, role, status, note }: ApplicationStatusProps) {
  const t = copyFor("application-status", TEXT);
  const keys = STATUS_KEYS[status];
  const base = { name, role };
  const v = { ...base, heading: t(keys.heading, base) };
  return (
    <EmailLayout illustration={STATUS_ILLUSTRATION[status]} preview={t("preview", v)} heading={v.heading} footerNote={t("footer_note", v)}>
      <P>{t("greeting", v)}</P>
      {paragraphs(t(keys.body, v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts items={[[t("label_role"), role]]} />
      {note ? <Quote>{note}</Quote> : null}
      {paragraphs(t(status === "rejected" ? "closing_rejected" : "closing", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
    </EmailLayout>
  );
}

ApplicationStatusUpdate.PreviewProps = {
  name: "Nusrat",
  role: "Product designer",
  status: "shortlisted",
  note: "Your case study on the logistics dashboard stood out.",
} satisfies ApplicationStatusProps;
