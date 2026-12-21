import { Cta, EmailLayout, P, RawLink, Small } from "./_components/layout";

export type MagicLinkProps = {
  url: string;
  expiresInMinutes: number;
};

/** Passwordless sign-in for team and client accounts (admins use password + TOTP instead). */
export default function MagicLink({ url, expiresInMinutes }: MagicLinkProps) {
  return (
    <EmailLayout
      preview={`Your sign-in link. It expires in ${expiresInMinutes} minutes.`}
      heading="Sign in to shakilxvs"
      footerNote="You're getting this because someone asked for a sign-in link for this address."
    >
      <P>Use the button below to sign in. The link works once and expires in {expiresInMinutes} minutes.</P>
      <Cta href={url}>Sign in</Cta>
      <RawLink href={url} />
      <Small>If you didn&apos;t ask for this, you can ignore this email. Nobody can sign in without the link.</Small>
    </EmailLayout>
  );
}

MagicLink.PreviewProps = {
  url: "https://shakilxvs.com/api/auth/magic-link/verify?token=preview-token",
  expiresInMinutes: 10,
} satisfies MagicLinkProps;
