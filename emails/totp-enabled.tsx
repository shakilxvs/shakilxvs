import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

export type TotpEnabledProps = {
  name?: string;
  /** Pre-formatted date and time, e.g. "22 Dec 2026, 14:05 UTC+6". */
  when: string;
  device?: string;
  securityUrl: string;
};

/** Confirms two-step verification was turned on. */
export default function TotpEnabled({ name, when, device, securityUrl }: TotpEnabledProps) {
  return (
    <EmailLayout
      preview="Two-step verification is now on for your account."
      heading="Two-step verification is on"
      footerNote="Security notice. We send these for every change to how you sign in."
    >
      <P>
        {name ? `Hi ${name}, two-step` : "Two-step"} verification is now on. You&apos;ll enter a code from your
        authenticator app each time you sign in.
      </P>
      <Facts
        items={[
          ["When", when],
          ["Device", device],
        ]}
      />
      <P>Keep your backup codes somewhere safe. Each one works once if you lose your phone.</P>
      <Cta href={securityUrl}>Review security settings</Cta>
      <Small>If this wasn&apos;t you, reset your password now and reply to this email.</Small>
    </EmailLayout>
  );
}

TotpEnabled.PreviewProps = {
  name: "Shakil",
  when: "22 Dec 2026, 14:05 (UTC+6)",
  device: "Safari on macOS",
  securityUrl: "https://shakilxvs.com/account/two-factor",
} satisfies TotpEnabledProps;
