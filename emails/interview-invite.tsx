import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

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

const FORMAT_LABEL = { video: "Video call", phone: "Phone call", "in-person": "In person" } as const;

export default function InterviewInvite(props: InterviewInviteProps) {
  const { name, role, when, durationMinutes, format, where, interviewer, confirmUrl } = props;
  return (
    <EmailLayout
      preview={`Interview for ${role}: ${when}`}
      heading={`Let's talk, ${name}`}
      footerNote="You're getting this because you applied on shakilxvs.com/careers."
    >
      <P>
        We&apos;d like to invite you to an interview for <strong>{role}</strong>. Please confirm the time, or pick
        another that suits you.
      </P>
      <Facts
        items={[
          ["When", when],
          ["Length", `${durationMinutes} minutes`],
          ["Format", FORMAT_LABEL[format]],
          ["Where", where],
          ["With", interviewer],
        ]}
      />
      <Cta href={confirmUrl}>Confirm or reschedule</Cta>
      <Small>No preparation needed beyond your portfolio or past work. Bring your questions too.</Small>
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
