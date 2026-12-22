import { EmailLayout, Facts, P, Small } from "./_components/layout";

export type InquiryReceivedProps = {
  name: string;
  projectType?: string;
  budget?: string;
  timeline?: string;
};

/** To the client, right after they send the project brief. */
export default function InquiryReceived({ name, projectType, budget, timeline }: InquiryReceivedProps) {
  return (
    <EmailLayout
      preview="We have your brief and will reply within two working days."
      heading={`Thanks, ${name}. We have your brief.`}
      footerNote="You're getting this because you sent a project brief on shakilxvs.com."
    >
      <P>
        A real person reads every brief. We&apos;ll reply within two working days with questions or a short plan for
        next steps.
      </P>
      <Facts
        items={[
          ["Project", projectType],
          ["Budget", budget],
          ["Timeline", timeline],
        ]}
      />
      <P>If you want to add files or context, just reply to this email.</P>
      <Small>shakilxvs works from Dhaka (UTC+6), Sunday to Thursday.</Small>
    </EmailLayout>
  );
}

InquiryReceived.PreviewProps = {
  name: "Ayesha",
  projectType: "Web app",
  budget: "$5k–$10k",
  timeline: "Next month",
} satisfies InquiryReceivedProps;
