import { Cta, EmailLayout, P } from "./_components/layout";
import { Markdown } from "./_components/markdown";

export type AnnouncementProps = {
  heading: string;
  preview: string;
  /** Plain-text paragraphs, in order. No HTML: everything is escaped. */
  paragraphs?: readonly string[];
  /** Body as rich text (document JSON) or the CMS markdown subset (broadcasts). Rendered after `paragraphs`. */
  markdown?: string;
  cta?: { label: string; url: string };
  /** Why the reader gets this (audience note), shown in the footer. */
  audienceNote?: string;
  /** Broadcasts: the reader's own one-click unsubscribe page. */
  unsubscribeUrl?: string;
};

/** Generic announcement for clients, the team or subscribers (news, holidays, one-off notes). */
export default function Announcement({ heading, preview, paragraphs = [], markdown, cta, audienceNote, unsubscribeUrl }: AnnouncementProps) {
  return (
    <EmailLayout preview={preview} heading={heading} footerNote={audienceNote} unsubscribeUrl={unsubscribeUrl}>
      {paragraphs.map((text, i) => (
        <P key={i}>{text}</P>
      ))}
      {markdown ? <Markdown source={markdown} /> : null}
      {cta ? <Cta href={cta.url}>{cta.label}</Cta> : null}
    </EmailLayout>
  );
}

Announcement.PreviewProps = {
  heading: "Studio hours over the holidays",
  preview: "We're on a short break from 30 Dec to 2 Jan.",
  paragraphs: ["We're taking a short break from 30 December to 2 January."],
  markdown:
    "Urgent issues on live projects are still covered. **Reply to this email** and the on-call engineer will pick it up.\n\n- Support replies: within 4 hours\n- New briefs: answered from 3 January",
  cta: { label: "See project status", url: "https://shakilxvs.com/portal" },
  audienceNote: "You're getting this because you're a shakilxvs client.",
  unsubscribeUrl: "https://shakilxvs.com/unsubscribe?t=preview",
} satisfies AnnouncementProps;
