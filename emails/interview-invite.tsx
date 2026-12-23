import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, Highlight, P, Small } from "./_components/layout";

export type InterviewInviteProps = {
  name: string;
  role: string;
  /** Pre-formatted, with timezone, e.g. "Tue 5 Jan 2027, 16:00 (UTC+6)". */
  when: string;
  durationMinutes: number;
  format: "video" | "phone" | "in-person";
  /** Meeting link, phone note or address. */
  where?: string;
  interviewer?: string;
  confirmUrl: string;
};

/** Editable words (Email → Templates). Placeholders: {name}, {role}, {when}, {minutes}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Interview invite: {role} | shakilxvs" },
    preview: { label: "Preview line", default: "Interview for {role}: {when}" },
    heading: { label: "Heading", default: "Let's talk, {name}" },
    intro_before: { label: "First paragraph, before the role", default: "We'd like to invite you to an interview for", hint: "The role follows in bold." },
    intro_after: {
      label: "First paragraph, after the role",
      default: ". Please confirm the time, or pick another that suits you.",
      hint: "Follows the role directly.",
    },
    label_when: { label: "Label: when", default: "When" },
    label_length: { label: "Label: length", default: "Length" },
    length: { label: "Length", default: "{minutes} minutes" },
    label_format: { label: "Label: format", default: "Format" },
    format_video: { label: "Format: video", default: "Video call" },
    format_phone: { label: "Format: phone", default: "Phone call" },
    format_in_person: { label: "Format: in person", default: "In person" },
    label_where: { label: "Label: where", default: "Where" },
    label_with: { label: "Label: interviewer", default: "With" },
    button: { label: "Button", default: "Confirm or reschedule" },
    small: { label: "Small print", default: "No preparation needed beyond your portfolio or past work. Bring your questions too.", multiline: true },
    footer_note: { label: "Why they got it", default: "You're getting this because you applied on shakilxvs.com/careers." },
  },
  ["name", "role", "when", "minutes"],
);

const FORMAT_KEY = { video: "format_video", phone: "format_phone", "in-person": "format_in_person" } as const;

export default function InterviewInvite(props: InterviewInviteProps) {
  const { name, role, when, durationMinutes, format, where, interviewer, confirmUrl } = props;
  const t = copyFor("interview-invite", TEXT);
  const v = { name, role, when, minutes: durationMinutes };
  return (
    <EmailLayout illustration={"interview"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      <P>
        {t("intro_before", v)} <strong>{role}</strong>
        {t("intro_after", v)}
      </P>
      <Highlight label={t("label_when")} value={when} />
      <Facts
        items={[
          [t("label_length"), t("length", v)],
          [t("label_format"), t(FORMAT_KEY[format], v)],
          [t("label_where"), where],
          [t("label_with"), interviewer],
        ]}
      />
      <Cta href={confirmUrl}>{t("button", v)}</Cta>
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

InterviewInvite.PreviewProps = {
  name: "Nusrat",
  role: "Product designer",
  when: "Tue 5 Jan 2027, 16:00 (UTC+6)",
  durationMinutes: 45,
  format: "video",
  where: "Google Meet (link after you confirm)",
  interviewer: "Shakil Ahmed",
  confirmUrl: "https://shakilxvs.com/careers/interview?token=preview-token",
} satisfies InterviewInviteProps;
