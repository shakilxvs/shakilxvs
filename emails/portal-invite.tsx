import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, P, RawLink, Small } from "./_components/layout";

export type PortalInviteProps = {
  name?: string;
  inviterName: string;
  company?: string;
  url: string;
  expiresInDays: number;
};

/** Editable words (Email → Templates). Placeholders: {name}, {inviter}, {company}, {days}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "{inviter} invited you to your shakilxvs client portal" },
    preview: { label: "Preview line", default: "{inviter} invited you to your shakilxvs client portal." },
    heading: { label: "Heading", default: "{name}, your client portal is ready" },
    heading_no_name: { label: "Heading (no name)", default: "Your client portal is ready", hint: "When we don't know their name." },
    intro: {
      label: "First paragraph",
      default:
        "See your invoices, pay links and projects with shakilxvs in one place. Accept to open it. There is no password: next time you sign in with a link sent to this address.",
      multiline: true,
    },
    label_company: { label: "Label: company", default: "Company" },
    label_invited_by: { label: "Label: invited by", default: "Invited by" },
    label_expires: { label: "Label: link expires", default: "Link expires" },
    expires: { label: "Expiry", default: "in {days} days" },
    button: { label: "Button", default: "Open your portal" },
    small: { label: "Small print", default: "If you weren't expecting this, you can ignore it. The invite expires on its own.", multiline: true },
    footer_note: { label: "Why they got it", default: "You're getting this because shakilxvs invited this billing address to the client portal." },
  },
  ["name", "inviter", "company", "days"],
);

/** Invite to the client portal. The link carries a single-use token; no password is ever set. */
export default function PortalInvite({ name, inviterName, company, url, expiresInDays }: PortalInviteProps) {
  const t = copyFor("portal-invite", TEXT);
  const v = { name: name ?? "", inviter: inviterName, company: company ?? "", days: expiresInDays };
  return (
    <EmailLayout illustration={"portal"} preview={t("preview", v)} heading={t(name ? "heading" : "heading_no_name", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_company"), company],
          [t("label_invited_by"), inviterName],
          [t("label_expires"), t("expires", v)],
        ]}
      />
      <Cta href={url}>{t("button", v)}</Cta>
      <RawLink href={url} />
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

PortalInvite.PreviewProps = {
  name: "Nadia",
  inviterName: "Shakil Ahmed",
  company: "Waypoint Dentistry",
  url: "https://shakilxvs.com/join/client?token=preview-token",
  expiresInDays: 3,
} satisfies PortalInviteProps;
