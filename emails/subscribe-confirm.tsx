import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, P, RawLink, Small } from "./_components/layout";

export type SubscribeConfirmProps = {
  name?: string;
  /** Single-use confirm page link. */
  url: string;
  expiresInDays: number;
};

/** Editable words (Email → Templates). Placeholders: {name}, {days}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Confirm your shakilxvs subscription" },
    preview: { label: "Preview line", default: "One click to confirm you want studio updates from shakilxvs." },
    heading: { label: "Heading", default: "Confirm your subscription, {name}" },
    heading_no_name: { label: "Heading (no name)", default: "Confirm your subscription", hint: "When we don't know their name." },
    intro: {
      label: "First paragraph",
      default:
        "Press the button to start getting occasional updates from shakilxvs: new work, notes from the studio and the odd announcement. A few emails a month at most.",
      multiline: true,
    },
    button: { label: "Button", default: "Yes, subscribe me" },
    small: {
      label: "Small print",
      default: "The link works for {days} days. If you didn't ask for this, ignore this email and you won't hear from us again.",
      multiline: true,
    },
    footer_note: { label: "Why they got it", default: "You're getting this because this address was entered to receive shakilxvs updates." },
  },
  ["name", "days"],
);

/** Double opt-in: nothing is sent to a new subscriber until they press this button. */
export default function SubscribeConfirm({ name, url, expiresInDays }: SubscribeConfirmProps) {
  const t = copyFor("subscribe-confirm", TEXT);
  const v = { name: name ?? "", days: expiresInDays };
  return (
    <EmailLayout illustration={"subscribe"} preview={t("preview", v)} heading={t(name ? "heading" : "heading_no_name", v)} footerNote={t("footer_note", v)}>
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

SubscribeConfirm.PreviewProps = {
  name: "Ayesha",
  url: "https://shakilxvs.com/subscribe/confirm?t=preview-token",
  expiresInDays: 7,
} satisfies SubscribeConfirmProps;
