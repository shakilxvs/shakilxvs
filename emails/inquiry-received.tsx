import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { EmailLayout, Facts, P, Small } from "./_components/layout";

export type InquiryReceivedProps = {
  name: string;
  projectType?: string;
  budget?: string;
  timeline?: string;
};

/** Editable words (Email → Templates). Placeholders: {name}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "We have your brief | shakilxvs" },
    preview: { label: "Preview line", default: "We have your brief and will reply within two working days." },
    heading: { label: "Heading", default: "Thanks, {name}. We have your brief." },
    intro: {
      label: "First paragraph",
      default: "A real person reads every brief. We'll reply within two working days with questions or a short plan for next steps.",
      multiline: true,
    },
    label_project: { label: "Label: project", default: "Project" },
    label_budget: { label: "Label: budget", default: "Budget" },
    label_timeline: { label: "Label: timeline", default: "Timeline" },
    outro: { label: "After the details", default: "If you want to add files or context, just reply to this email.", multiline: true },
    small: { label: "Small print", default: "shakilxvs works from Dhaka (UTC+6), Sunday to Thursday.", multiline: true },
    footer_note: { label: "Why they got it", default: "You're getting this because you sent a project brief on shakilxvs.com." },
  },
  ["name"],
);

/** To the client, right after they send the project brief. */
export default function InquiryReceived({ name, projectType, budget, timeline }: InquiryReceivedProps) {
  const t = copyFor("inquiry-received", TEXT);
  const v = { name };
  return (
    <EmailLayout illustration={"sent"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_project"), projectType],
          [t("label_budget"), budget],
          [t("label_timeline"), timeline],
        ]}
      />
      {paragraphs(t("outro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

InquiryReceived.PreviewProps = {
  name: "Ayesha",
  projectType: "Web app",
  budget: "$5k–$10k",
  timeline: "Next month",
} satisfies InquiryReceivedProps;
