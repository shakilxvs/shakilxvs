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

/** To the sender, right after a short contact form (general, partnership, consultation, support). */
export default function ContactReceived({ name, topic, support, reference, facts }: ContactReceivedProps) {
  const what = support ? "support request" : "message";
  return (
    <EmailLayout
      preview={`We have your ${what} and will reply soon.`}
      heading={`Thanks, ${name}. We have your ${what}.`}
      footerNote={`You're getting this because you sent a ${what} on shakilxvs.com.`}
    >
      <P>
        {support
          ? "A real person reads every support request. We'll look into it and reply as soon as we can, sooner for anything marked urgent."
          : "A real person reads every message. We'll reply within two working days."}
      </P>
      <Facts items={[["Topic", topic], ["Reference", reference], ...facts.map((f) => [f.label, f.value] as const)]} />
      <P>{support ? "If you have screenshots or more detail, reply to this email and keep the reference in the subject." : "If you want to add anything, just reply to this email."}</P>
      <Small>shakilxvs works from Dhaka (UTC+6), Sunday to Thursday.</Small>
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
