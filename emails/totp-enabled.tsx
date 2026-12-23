import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { EmailLayout, Facts, P, Small, TextLink } from "./_components/layout";

export type TotpEnabledProps = {
  name?: string;
  /** Pre-formatted date and time, e.g. "22 Dec 2026, 14:05 UTC+6". */
  when: string;
  device?: string;
  securityUrl: string;
};

/** Editable words (Email → Templates). Placeholders: {name}, {when}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Two-step verification is on | shakilxvs" },
    preview: { label: "Preview line", default: "Two-step verification is now on for your account." },
    heading: { label: "Heading", default: "Two-step verification is on" },
    intro: {
      label: "First paragraph",
      default: "Hi {name}, two-step verification is now on. You'll enter a code from your authenticator app each time you sign in.",
      multiline: true,
    },
    intro_no_name: {
      label: "First paragraph (no name)",
      default: "Two-step verification is now on. You'll enter a code from your authenticator app each time you sign in.",
      hint: "When we don't know their name.",
      multiline: true,
    },
    label_when: { label: "Label: when", default: "When" },
    label_device: { label: "Label: device", default: "Device" },
    outro: {
      label: "After the details",
      default: "Keep your backup codes somewhere safe. Each one works once if you lose your phone.",
      multiline: true,
    },
    button: { label: "Button", default: "Review security settings" },
    small: { label: "Small print", default: "If this wasn't you, reset your password now and reply to this email.", multiline: true },
    footer_note: { label: "Why they got it", default: "Security notice. We send these for every change to how you sign in." },
  },
  ["name", "when"],
);

/** Confirms two-step verification was turned on. */
export default function TotpEnabled({ name, when, device, securityUrl }: TotpEnabledProps) {
  const t = copyFor("totp-enabled", TEXT);
  const v = { name: name ?? "", when };
  return (
    <EmailLayout illustration={"shield"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t(name ? "intro" : "intro_no_name", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_when"), when],
          [t("label_device"), device],
        ]}
      />
      {paragraphs(t("outro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <TextLink href={securityUrl}>{t("button", v)}</TextLink>
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

TotpEnabled.PreviewProps = {
  name: "Shakil",
  when: "22 Dec 2026, 14:05 (UTC+6)",
  device: "Safari on macOS",
  securityUrl: "https://shakilxvs.com/account/two-factor",
} satisfies TotpEnabledProps;
