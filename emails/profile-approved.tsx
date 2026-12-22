import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { EmailLayout, P, TextLink } from "./_components/layout";

export type ProfileApprovedProps = {
  name: string;
  /** "profile" the first time, "profile changes" after that. */
  what: string;
  /** Where it shows, in a sentence ("It's live at …", or who can see it). */
  where: string;
  /** Their public profile when it is listed, else their hub profile page. */
  url: string;
};

/** Editable words (Email → Templates). Placeholders: {first}, {name}, {what}, {where}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Approved: your {what} | shakilxvs" },
    preview: { label: "Preview line", default: "The owner approved your {what}." },
    heading: { label: "Heading", default: "Approved: your {what}" },
    body: {
      label: "Text",
      default: "Good news, {first}: the owner approved your {what}. {where}\n\nYou can update it any time from the team hub. Changes go live after approval.",
      hint: "Leave a blank line between paragraphs. {where} says where it shows: “It's live at …” for a public profile, otherwise who can see it.",
      multiline: true,
    },
    button: { label: "Button", default: "View your profile" },
    footer_note: { label: "Why they got it", default: "You're getting this because your shakilxvs team profile was approved." },
  },
  ["first", "name", "what", "where"],
);

/** To the member when the owner approves their profile (or changes). */
export default function ProfileApproved({ name, what, where, url }: ProfileApprovedProps) {
  const t = copyFor("profile-approved", TEXT);
  const v = { first: name.split(/\s+/)[0] || name, name, what, where };
  return (
    <EmailLayout illustration={"profile-approved"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("body", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <TextLink href={url}>{t("button", v)}</TextLink>
    </EmailLayout>
  );
}

ProfileApproved.PreviewProps = {
  name: "Rafi Hasan",
  what: "profile changes",
  where: "It's live at shakilxvs.com/team/rafi.",
  url: "https://shakilxvs.com/team/rafi",
} satisfies ProfileApprovedProps;
