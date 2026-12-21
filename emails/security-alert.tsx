import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

export const SECURITY_EVENTS = {
  "new-sign-in": { title: "New sign-in to your account", body: "Your account was just signed in to." },
  "password-changed": { title: "Your password was changed", body: "The password for your account was changed." },
  "totp-disabled": {
    title: "Two-step verification was turned off",
    body: "Two-step verification was turned off for your account. Signing in now needs only your password.",
  },
  "backup-codes-regenerated": {
    title: "New backup codes were created",
    body: "New backup codes were created for your account. The old ones no longer work.",
  },
} as const;

export type SecurityEvent = keyof typeof SECURITY_EVENTS;

export type SecurityAlertProps = {
  event: SecurityEvent;
  when: string;
  device?: string;
  /** Approximate location from the IP (city, country). Never the raw IP. */
  location?: string;
  securityUrl: string;
};

export default function SecurityAlert({ event, when, device, location, securityUrl }: SecurityAlertProps) {
  const copy = SECURITY_EVENTS[event];
  return (
    <EmailLayout
      preview={`${copy.title}. If this was you, there's nothing to do.`}
      heading={copy.title}
      footerNote="Security notice. We send these for every change to how you sign in."
    >
      <P>{copy.body} If this was you, there&apos;s nothing to do.</P>
      <Facts
        items={[
          ["When", when],
          ["Device", device],
          ["Location", location],
        ]}
      />
      <Cta href={securityUrl}>Review security settings</Cta>
      <Small>
        If this wasn&apos;t you, reset your password and sign out other sessions from your security settings, then
        reply to this email so we can help.
      </Small>
    </EmailLayout>
  );
}

SecurityAlert.PreviewProps = {
  event: "new-sign-in",
  when: "22 Dec 2026, 14:05 (UTC+6)",
  device: "Chrome on Windows",
  location: "Dhaka, Bangladesh",
  securityUrl: "https://shakilxvs.com/account/security",
} satisfies SecurityAlertProps;
