import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, P, RawLink } from "./_components/layout";

export type ProfileApprovedAlertProps = {
  name: string;
  /** "profile" the first time, "profile changes" after that. */
  what: string;
  /** Who approved it. */
  approver: string;
  /** Where it shows, in a sentence (see profile-approved). */
  where: string;
  /** The member's page in Admin → Team. */
  url: string;
};

/** Editable words (Email → Templates). Placeholders: {name}, {what}, {approver}, {where}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Approved: {name}'s {what}" },
    preview: { label: "Preview line", default: "{approver} approved {name}'s {what}." },
    heading: { label: "Heading", default: "Approved: {name}'s {what}" },
    body: { label: "Text", default: "{approver} approved {name}'s {what}. {where}", hint: "Leave a blank line between paragraphs.", multiline: true },
    button: { label: "Button", default: "Open in admin" },
    footer_note: { label: "Why they got it", default: "Admin record. Every admin address gets one when a profile is approved." },
  },
  ["name", "what", "approver", "where"],
);

/** To every admin address when a profile (or changes) is approved: a record for the team. */
export default function ProfileApprovedAlert({ name, what, approver, where, url }: ProfileApprovedAlertProps) {
  const t = copyFor("profile-approved-alert", TEXT);
  const v = { name, what, approver, where };
  return (
    <EmailLayout illustration={"profile-approved"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("body", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Cta href={url}>{t("button", v)}</Cta>
      <RawLink href={url} />
    </EmailLayout>
  );
}

ProfileApprovedAlert.PreviewProps = {
  name: "Rafi Hasan",
  what: "profile changes",
  approver: "Shakil Ahmed",
  where: "It's live at shakilxvs.com/team/rafi.",
  url: "https://shakilxvs.com/admin/people/preview",
} satisfies ProfileApprovedAlertProps;
