import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, P, RawLink } from "./_components/layout";

export type ProfileReviewAlertProps = {
  name: string;
  /** "profile" the first time, "profile changes" after that. */
  what: string;
  handle: string;
  /** Labels of the fields that changed, if any. */
  changed: string[];
  /** The member's page in Admin → Team. */
  url: string;
};

/** Editable words (Email → Templates). Placeholders: {name}, {what}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "{name} sent {what} for approval" },
    preview: { label: "Preview line", default: "Review what changed, then approve it or send it back." },
    heading: { label: "Heading", default: "{name} sent {what} for approval" },
    body: {
      label: "Text",
      default: "Review what changed, then approve it or send it back with a note. Nothing is public until you approve it.",
      hint: "Leave a blank line between paragraphs.",
      multiline: true,
    },
    label_member: { label: "Label: member", default: "Member" },
    label_profile: { label: "Label: profile", default: "Profile" },
    label_changed: { label: "Label: what changed", default: "Changed" },
    button: { label: "Button", default: "Review in admin" },
    footer_note: { label: "Why they got it", default: "Admin alert. Approve or send back from Admin → Team." },
  },
  ["name", "what"],
);

/** To every admin address when a member sends their profile (or changes) for approval. */
export default function ProfileReviewAlert({ name, what, handle, changed, url }: ProfileReviewAlertProps) {
  const t = copyFor("profile-review-alert", TEXT);
  const v = { name, what };
  return (
    <EmailLayout illustration={"profile"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("body", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_member"), name],
          [t("label_profile"), `/team/${handle}`],
          ...(changed.length ? ([[t("label_changed"), changed.join(", ")]] as [string, string][]) : []),
        ]}
      />
      <Cta href={url}>{t("button", v)}</Cta>
      <RawLink href={url} />
    </EmailLayout>
  );
}

ProfileReviewAlert.PreviewProps = {
  name: "Rafi Hasan",
  what: "profile changes",
  handle: "rafi",
  changed: ["Skills", "Technologies", "Experience"],
  url: "https://shakilxvs.com/admin/people/preview",
} satisfies ProfileReviewAlertProps;
