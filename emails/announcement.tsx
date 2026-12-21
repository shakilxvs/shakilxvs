import { Cta, EmailLayout, P } from "./_components/layout";

export type AnnouncementProps = {
  heading: string;
  preview: string;
  /** Plain-text paragraphs, in order. No HTML: everything is escaped. */
  paragraphs: readonly string[];
  cta?: { label: string; url: string };
  /** Why the reader gets this (audience note), shown in the footer. */
  audienceNote?: string;
};

/** Generic announcement for clients or the team (product news, holidays, policy changes). */
export default function Announcement({ heading, preview, paragraphs, cta, audienceNote }: AnnouncementProps) {
  return (
    <EmailLayout preview={preview} heading={heading} footerNote={audienceNote}>
      {paragraphs.map((text, i) => (
        <P key={i}>{text}</P>
      ))}
      {cta ? <Cta href={cta.url}>{cta.label}</Cta> : null}
    </EmailLayout>
  );
}

Announcement.PreviewProps = {
  heading: "Studio hours over the holidays",
  preview: "We're on a short break from 30 Dec to 2 Jan.",
  paragraphs: [
    "We're taking a short break from 30 December to 2 January.",
    "Urgent issues on live projects are still covered. Reply to this email and the on-call engineer will pick it up.",
  ],
  cta: { label: "See project status", url: "https://shakilxvs.com/portal" },
  audienceNote: "You're getting this because you're a shakilxvs client.",
} satisfies AnnouncementProps;
