import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, P, RawLink, Small } from "./_components/layout";

export type PasswordResetProps = {
  url: string;
  expiresInMinutes: number;
};

/** Editable words (Email → Templates). Placeholders: {minutes}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Reset your shakilxvs password" },
    preview: { label: "Preview line", default: "Set a new password. The link expires in {minutes} minutes." },
    heading: { label: "Heading", default: "Reset your password" },
    intro: { label: "First paragraph", default: "Use the button below to set a new password. It expires in {minutes} minutes.", multiline: true },
    button: { label: "Button", default: "Set a new password" },
    small: {
      label: "Small print",
      default:
        "If you didn't ask for this, ignore this email and your password stays the same. Setting a new one signs you out on every other device.",
      multiline: true,
    },
    footer_note: { label: "Why they got it", default: "You're getting this because someone asked to reset the password for this address." },
  },
  ["minutes"],
);

export default function PasswordReset({ url, expiresInMinutes }: PasswordResetProps) {
  const t = copyFor("password-reset", TEXT);
  const v = { minutes: expiresInMinutes };
  return (
    <EmailLayout illustration={"key"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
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

PasswordReset.PreviewProps = {
  url: "https://shakilxvs.com/reset-password?token=preview-token",
  expiresInMinutes: 60,
} satisfies PasswordResetProps;
