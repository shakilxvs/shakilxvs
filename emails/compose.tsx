import type { Block } from "../src/modules/email/rich";
import { EmailLayout } from "./_components/layout";
import { RichBody } from "./_components/rich";
import { SignatureBlock, type EmailSignature } from "./_components/signature";

export type ComposeProps = {
  subject: string;
  /** Inbox preview line; empty shows none. */
  preheader: string;
  blocks: Block[];
  signature?: EmailSignature | null;
};

/** A letter written in Admin → Email → Compose, or a saved template: the editor's blocks and a signature. */
export default function Compose({ preheader, blocks, signature }: ComposeProps) {
  return (
    <EmailLayout preview={preheader} signoff={!signature}>
      <RichBody blocks={blocks} />
      {signature ? <SignatureBlock signature={signature} /> : null}
    </EmailLayout>
  );
}

Compose.PreviewProps = {
  subject: "Kick-off notes and next steps",
  preheader: "The plan for the next two weeks, and one question for you.",
  blocks: [
    { t: "p", runs: [{ v: "Hi Ayesha," }] },
    {
      t: "p",
      runs: [
        { v: "Thanks for the time today. Here is what we agreed, so we're working from the " },
        { v: "same page", b: true },
        { v: "." },
      ],
    },
    { t: "h3", runs: [{ v: "Next two weeks" }] },
    {
      t: "ul",
      items: [[{ v: "Design sprint: flows and first screens" }], [{ v: "Technical spike on the payment provider" }], [{ v: "Weekly check-in, Thursdays at 4 pm" }]],
    },
    { t: "button", label: "Open the project board", href: "https://shakilxvs.com/portal", align: "left" },
    { t: "p", runs: [{ v: "Talk soon." }] },
  ],
  signature: {
    fullName: "Shakil Ahmed",
    title: "Founder",
    company: "shakilxvs",
    imageUrl: "",
    imageShape: "round",
    phone: "",
    email: "hey@shakilxvs.com",
    website: "https://shakilxvs.com",
    links: [{ label: "Book a call", href: "https://shakilxvs.com/contact" }],
    socials: [{ label: "LinkedIn", href: "https://linkedin.com/in/shakilxvs" }],
  },
} satisfies ComposeProps;
