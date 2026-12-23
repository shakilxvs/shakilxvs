import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, P, RawLink, Small } from "./_components/layout";

export type MagicLinkProps = {
  url: string;
  expiresInMinutes: number;
};

/** Editable words (Email → Templates). Placeholders: {minutes}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Your shakilxvs sign-in link" },
    preview: { label: "Preview line", default: "Your sign-in link. It expires in {minutes} minutes." },
    heading: { label: "Heading", default: "Sign in to shakilxvs" },
    intro: { label: "First paragraph", default: "Use the button below to sign in. The link works once and expires in {minutes} minutes.", multiline: true },
    button: { label: "Button", default: "Sign in" },
    small: {
      label: "Small print",
      default: "If you didn't ask for this, you can ignore this email. Nobody can sign in without the link.",
      multiline: true,
    },
    footer_note: { label: "Why they got it", default: "You're getting this because someone asked for a sign-in link for this address." },
  },
  ["minutes"],
);

/** Passwordless sign-in for team and client accounts (admins use password + TOTP instead). */
export default function MagicLink({ url, expiresInMinutes }: MagicLinkProps) {
  const t = copyFor("magic-link", TEXT);
  const v = { minutes: expiresInMinutes };
  return (
    <EmailLayout illustration={"link"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Cta href={url}>{t("button", v)}</Cta>
      <RawLink href={url} />
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

MagicLink.PreviewProps = {
  url: "https://shakilxvs.com/api/auth/magic-link/verify?token=preview-token",
  expiresInMinutes: 10,
} satisfies MagicLinkProps;
