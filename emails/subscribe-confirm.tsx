import { Cta, EmailLayout, P, RawLink, Small } from "./_components/layout";

export type SubscribeConfirmProps = {
  name?: string;
  /** Single-use confirm page link. */
  url: string;
  expiresInDays: number;
};

/** Double opt-in: nothing is sent to a new subscriber until they press this button. */
export default function SubscribeConfirm({ name, url, expiresInDays }: SubscribeConfirmProps) {
  return (
    <EmailLayout
      preview="One click to confirm you want studio updates from shakilxvs."
      heading={name ? `Confirm your subscription, ${name}` : "Confirm your subscription"}
      footerNote="You're getting this because this address was entered to receive shakilxvs updates."
    >
      <P>
        Press the button to start getting occasional updates from shakilxvs: new work, notes from the studio and the odd
        announcement. A few emails a month at most.
      </P>
      <Cta href={url}>Yes, subscribe me</Cta>
      <RawLink href={url} />
      <Small>
        The link works for {expiresInDays} days. If you didn&apos;t ask for this, ignore this email and you won&apos;t hear
        from us again.
      </Small>
    </EmailLayout>
  );
}

SubscribeConfirm.PreviewProps = {
  name: "Ayesha",
  url: "https://shakilxvs.com/subscribe/confirm?t=preview-token",
  expiresInDays: 7,
} satisfies SubscribeConfirmProps;
