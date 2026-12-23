import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

/**
 * Editable words (Email → Templates). Placeholders: {event} (subject), {heading}, {details},
 * {when}. Each event has its own name for the subject, heading and details.
 */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Security alert: {event} | shakilxvs", hint: "{event} is the event's short name, below." },
    event_new_sign_in: { label: "Short name: new sign-in", default: "new sign-in" },
    event_password_changed: { label: "Short name: password changed", default: "password changed" },
    event_totp_disabled: { label: "Short name: two-step turned off", default: "two-step verification turned off" },
    event_backup_codes: { label: "Short name: new backup codes", default: "new backup codes" },
    preview: { label: "Preview line", default: "{heading}. If this was you, there's nothing to do.", hint: "{heading} is the event's heading, below." },
    heading_new_sign_in: { label: "Heading: new sign-in", default: "New sign-in to your account" },
    heading_password_changed: { label: "Heading: password changed", default: "Your password was changed" },
    heading_totp_disabled: { label: "Heading: two-step turned off", default: "Two-step verification was turned off" },
    heading_backup_codes: { label: "Heading: new backup codes", default: "New backup codes were created" },
    details_new_sign_in: { label: "What happened: new sign-in", default: "Your account was just signed in to." },
    details_password_changed: { label: "What happened: password changed", default: "The password for your account was changed." },
    details_totp_disabled: {
      label: "What happened: two-step turned off",
      default: "Two-step verification was turned off for your account. Signing in now needs only your password.",
    },
    details_backup_codes: {
      label: "What happened: new backup codes",
      default: "New backup codes were created for your account. The old ones no longer work.",
    },
    intro: {
      label: "First paragraph",
      default: "{details} If this was you, there's nothing to do.",
      hint: "{details} is the event's 'What happened' text.",
      multiline: true,
    },
    label_when: { label: "Label: when", default: "When" },
    label_device: { label: "Label: device", default: "Device" },
    label_location: { label: "Label: location", default: "Location" },
    button: { label: "Button", default: "Review security settings" },
    small: {
      label: "Small print",
      default:
        "If this wasn't you, reset your password and sign out other sessions from your security settings, then reply to this email so we can help.",
      multiline: true,
    },
    footer_note: { label: "Why they got it", default: "Security notice. We send these for every change to how you sign in." },
  },
  ["event", "heading", "details", "when"],
);

/** Which words each event uses. */
export const SECURITY_EVENT_KEYS = {
  "new-sign-in": { event: "event_new_sign_in", heading: "heading_new_sign_in", details: "details_new_sign_in" },
  "password-changed": { event: "event_password_changed", heading: "heading_password_changed", details: "details_password_changed" },
  "totp-disabled": { event: "event_totp_disabled", heading: "heading_totp_disabled", details: "details_totp_disabled" },
  "backup-codes-regenerated": { event: "event_backup_codes", heading: "heading_backup_codes", details: "details_backup_codes" },
} as const;

/** The drawing for each event: a padlock for a sign-in, a key for the password, a shield for 2-step. */
const EVENT_ILLUSTRATION = {
  "new-sign-in": "signin",
  "password-changed": "key",
  "totp-disabled": "shield",
  "backup-codes-regenerated": "shield",
} as const;

export type SecurityEvent = keyof typeof SECURITY_EVENT_KEYS;

export type SecurityAlertProps = {
  event: SecurityEvent;
  when: string;
  device?: string;
  /** Approximate location from the IP (city, country). Never the raw IP. */
  location?: string;
  securityUrl: string;
};

export default function SecurityAlert({ event, when, device, location, securityUrl }: SecurityAlertProps) {
  const t = copyFor("security-alert", TEXT);
  const keys = SECURITY_EVENT_KEYS[event];
  const base = { when };
  const v = { ...base, event: t(keys.event, base), heading: t(keys.heading, base), details: t(keys.details, base) };
  return (
    <EmailLayout illustration={EVENT_ILLUSTRATION[event]} preview={t("preview", v)} heading={v.heading} footerNote={t("footer_note", v)}>
      {paragraphs(t("intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_when"), when],
          [t("label_device"), device],
          [t("label_location"), location],
        ]}
      />
      <Cta href={securityUrl}>{t("button", v)}</Cta>
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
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
