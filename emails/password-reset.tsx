import { Cta, EmailLayout, P, RawLink, Small } from "./_components/layout";

export type PasswordResetProps = {
  url: string;
  expiresInMinutes: number;
};

export default function PasswordReset({ url, expiresInMinutes }: PasswordResetProps) {
  return (
    <EmailLayout
      preview={`Set a new password. The link expires in ${expiresInMinutes} minutes.`}
      heading="Reset your password"
      footerNote="You're getting this because someone asked to reset the password for this address."
    >
      <P>Use the button below to set a new password. It expires in {expiresInMinutes} minutes.</P>
      <Cta href={url}>Set a new password</Cta>
      <RawLink href={url} />
      <Small>
        If you didn&apos;t ask for this, ignore this email and your password stays the same. Setting a new one signs
        you out on every other device.
      </Small>
    </EmailLayout>
  );
}

PasswordReset.PreviewProps = {
  url: "https://shakilxvs.com/reset-password?token=preview-token",
  expiresInMinutes: 60,
} satisfies PasswordResetProps;
