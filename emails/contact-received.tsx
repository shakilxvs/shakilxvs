import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { EmailLayout, Facts, P, Small } from "./_components/layout";

export type ContactReceivedProps = {
  name: string;
  /** The contact route, e.g. "Business partnership" or "Client support". */
  topic: string;
  /** Support routes (client support, existing project support) get support wording. */
  support: boolean;
  reference: string;
  facts: { label: string; value: string }[];
};

const SUPPORT = "Support routes (client support, existing project support) use this.";

/** Editable words (Email → Templates). Placeholders: {name}, {topic}, {reference}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "We have your message | shakilxvs" },
    subject_support: { label: "Subject (support)", default: "We have your support request | shakilxvs", hint: SUPPORT },
    preview: { label: "Preview line", default: "We have your message and will reply soon." },
    preview_support: { label: "Preview line (support)", default: "We have your support request and will reply soon." },
    heading: { label: "Heading", default: "Thanks, {name}. We have your message." },
    heading_support: { label: "Heading (support)", default: "Thanks, {name}. We have your support request." },
    intro: { label: "First paragraph", default: "A real person reads every message. We'll reply within two working days.", multiline: true },
    intro_support: {
      label: "First paragraph (support)",
      default: "A real person reads every support request. We'll look into it and reply as soon as we can, sooner for anything marked urgent.",
      multiline: true,
    },
    label_topic: { label: "Label: topic", default: "Topic" },
    label_reference: { label: "Label: reference", default: "Reference" },
    outro: { label: "After the details", default: "If you want to add anything, just reply to this email.", multiline: true },
    outro_support: {
      label: "After the details (support)",
      default: "If you have screenshots or more detail, reply to this email and keep the reference in the subject.",
      multiline: true,
    },
    small: { label: "Small print", default: "shakilxvs works from Dhaka (UTC+6), Sunday to Thursday.", multiline: true },
    footer_note: { label: "Why they got it", default: "You're getting this because you sent a message on shakilxvs.com." },
    footer_note_support: { label: "Why they got it (support)", default: "You're getting this because you sent a support request on shakilxvs.com." },
  },
  ["name", "topic", "reference"],
);

/** To the sender, right after a short contact form (general, partnership, consultation, support). */
export default function ContactReceived({ name, topic, support, reference, facts }: ContactReceivedProps) {
  const t = copyFor("contact-received", TEXT);
  const v = { name, topic, reference };
  return (
    <EmailLayout illustration={"sent"}
      preview={t(support ? "preview_support" : "preview", v)}
      heading={t(support ? "heading_support" : "heading", v)}
      footerNote={t(support ? "footer_note_support" : "footer_note", v)}
    >
      {paragraphs(t(support ? "intro_support" : "intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts items={[[t("label_topic"), topic], [t("label_reference"), reference], ...facts.map((f) => [f.label, f.value] as const)]} />
      {paragraphs(t(support ? "outro_support" : "outro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

ContactReceived.PreviewProps = {
  name: "Ayesha",
  topic: "Existing project support",
  support: true,
  reference: "CO-1A2B3C4D",
  facts: [
    { label: "Website or app address", value: "https://example.com/" },
    { label: "Urgency", value: "Normal" },
  ],
} satisfies ContactReceivedProps;
