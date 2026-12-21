import { EmailLayout, Facts, P, Small } from "./_components/layout";

export type ApplicationReceivedProps = {
  name: string;
  role: string;
  reference?: string;
};

/** To a candidate after they apply on the careers page. */
export default function ApplicationReceived({ name, role, reference }: ApplicationReceivedProps) {
  return (
    <EmailLayout
      preview={`We received your application for ${role}.`}
      heading={`Thanks for applying, ${name}`}
      footerNote="You're getting this because you applied on shakilxvs.com/careers."
    >
      <P>
        We received your application for <strong>{role}</strong>. Someone on the team reviews every application, and
        we&apos;ll write to you either way, usually within 10 working days.
      </P>
      <Facts
        items={[
          ["Role", role],
          ["Reference", reference],
        ]}
      />
      <Small>To add or correct anything, reply to this email and keep the reference in the subject.</Small>
    </EmailLayout>
  );
}

ApplicationReceived.PreviewProps = {
  name: "Nusrat",
  role: "Product designer",
  reference: "APP-2026-0142",
} satisfies ApplicationReceivedProps;
