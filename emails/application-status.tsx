import { EmailLayout, Facts, P, Quote } from "./_components/layout";

export const APPLICATION_STATUS_COPY = {
  reviewing: {
    heading: "Your application is in review",
    body: "Your application is with the team now. We'll be in touch with next steps.",
  },
  shortlisted: {
    heading: "You're on the shortlist",
    body: "Good news: you're on the shortlist. We'll contact you soon to arrange a conversation.",
  },
  "on-hold": {
    heading: "Your application is on hold",
    body: "We've paused hiring for this role for now. Your application stays on file, and we'll write if it reopens.",
  },
  rejected: {
    heading: "An update on your application",
    body: "Thank you for your time and interest. We've decided not to move forward with your application for this role.",
  },
} as const;

export type ApplicationStatus = keyof typeof APPLICATION_STATUS_COPY;

export type ApplicationStatusProps = {
  name: string;
  role: string;
  status: ApplicationStatus;
  /** Optional personal note from the reviewer. */
  note?: string;
};

export default function ApplicationStatusUpdate({ name, role, status, note }: ApplicationStatusProps) {
  const copy = APPLICATION_STATUS_COPY[status];
  return (
    <EmailLayout
      preview={`${copy.heading}: ${role}`}
      heading={copy.heading}
      footerNote="You're getting this because you applied on shakilxvs.com/careers."
    >
      <P>Hi {name},</P>
      <P>{copy.body}</P>
      <Facts items={[["Role", role]]} />
      {note ? <Quote>{note}</Quote> : null}
      {status === "rejected" ? (
        <P>We&apos;d be glad to see you apply again for future roles.</P>
      ) : (
        <P>Questions? Reply to this email.</P>
      )}
    </EmailLayout>
  );
}

ApplicationStatusUpdate.PreviewProps = {
  name: "Nusrat",
  role: "Product designer",
  status: "shortlisted",
  note: "Your case study on the logistics dashboard stood out.",
} satisfies ApplicationStatusProps;
