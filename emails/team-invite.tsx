import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, P, RawLink, Small } from "./_components/layout";

export type TeamInviteProps = {
  name?: string;
  inviterName: string;
  role: string;
  url: string;
  expiresInDays: number;
  /** Set when the invite follows a hire from careers: the email congratulates them first. */
  hired?: { ref?: string };
};

const HIRED = "When the invite follows a hire from careers.";
const NO_NAME = "When we don't know their name.";

/** Editable words (Email → Templates). Placeholders: {name}, {inviter}, {role}, {days}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "{inviter} invited you to join shakilxvs" },
    subject_hired: { label: "Subject (new hire)", default: "Congratulations: you're joining shakilxvs as {role}", hint: HIRED },
    preview: { label: "Preview line", default: "{inviter} invited you to join shakilxvs as {role}." },
    preview_hired: { label: "Preview line (new hire)", default: "Congratulations: you're joining shakilxvs as {role}.", hint: HIRED },
    heading: { label: "Heading", default: "{name}, you're invited to the team" },
    heading_no_name: { label: "Heading (no name)", default: "You're invited to the team", hint: NO_NAME },
    heading_hired: { label: "Heading (new hire)", default: "Congratulations, {name}!", hint: HIRED },
    heading_hired_no_name: { label: "Heading (new hire, no name)", default: "Congratulations!", hint: `${HIRED} ${NO_NAME}` },
    intro: {
      label: "First paragraph",
      default: "{inviter} invited you to join shakilxvs. Accept to set up your account and team profile.",
      multiline: true,
    },
    intro_hired: {
      label: "First paragraphs (new hire)",
      default:
        "You got the {role} role. We loved your application and we're glad you're joining us.\n\nAccept the invite to set up your account and your team profile. Once we approve your profile, you're in the team hub and on the team page.",
      hint: `${HIRED} Leave a blank line between paragraphs.`,
      multiline: true,
    },
    label_role: { label: "Label: role", default: "Role" },
    label_invited_by: { label: "Label: invited by", default: "Invited by" },
    label_application: { label: "Label: application reference", default: "Your application" },
    label_expires: { label: "Label: link expires", default: "Link expires" },
    expires: { label: "Expiry", default: "in {days} days" },
    button: { label: "Button", default: "Accept invite" },
    small: { label: "Small print", default: "If you weren't expecting this, you can ignore it. The invite expires on its own.", multiline: true },
    small_hired: {
      label: "Small print (new hire)",
      default: "If the link runs out before you use it, reply to this email and we'll send a new one.",
      hint: HIRED,
      multiline: true,
    },
    footer_note: { label: "Why they got it", default: "You're getting this because a shakilxvs admin invited this address." },
    footer_note_hired: {
      label: "Why they got it (new hire)",
      default: "You're getting this because you applied to shakilxvs and we'd like you on the team.",
      hint: HIRED,
    },
  },
  ["name", "inviter", "role", "days"],
);

/** Invite to join the team hub. The link carries a single-use token. */
export default function TeamInvite({ name, inviterName, role, url, expiresInDays, hired }: TeamInviteProps) {
  const t = copyFor("team-invite", TEXT);
  const v = { name: name ?? "", inviter: inviterName, role, days: expiresInDays };
  const heading = hired ? (name ? "heading_hired" : "heading_hired_no_name") : name ? "heading" : "heading_no_name";
  return (
    <EmailLayout
      illustration={hired ? "welcome" : undefined}
      preview={t(hired ? "preview_hired" : "preview", v)}
      heading={t(heading, v)}
      footerNote={t(hired ? "footer_note_hired" : "footer_note", v)}
    >
      {paragraphs(t(hired ? "intro_hired" : "intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_role"), role],
          [t("label_invited_by"), inviterName],
          ...(hired?.ref ? ([[t("label_application"), hired.ref]] as [string, string][]) : []),
          [t("label_expires"), t("expires", v)],
        ]}
      />
      <Cta href={url}>{t("button", v)}</Cta>
      <RawLink href={url} />
      {paragraphs(t(hired ? "small_hired" : "small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

TeamInvite.PreviewProps = {
  name: "Rafi",
  inviterName: "Shakil Ahmed",
  role: "Frontend engineer",
  url: "https://shakilxvs.com/join?token=preview-token",
  expiresInDays: 7,
} satisfies TeamInviteProps;
