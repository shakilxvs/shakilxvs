import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { EmailLayout, P, TextLink } from "./_components/layout";

export type ProfileSubmittedProps = {
  name: string;
  /** "profile" the first time, "profile changes" after that. */
  what: string;
  /** Their profile page in the team hub. */
  url: string;
};

/** Editable words (Email → Templates). Placeholders: {first}, {name}, {what}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "We have your {what} | shakilxvs" },
    preview: { label: "Preview line", default: "The owner will review your {what} soon." },
    heading: { label: "Heading", default: "Thanks, {first}. We have your {what}." },
    body: {
      label: "Text",
      default:
        "The owner will review your {what} soon, and we'll email you when it's live.\n\nYou can keep editing in the team hub. Sending it again replaces what's waiting.",
      hint: "Leave a blank line between paragraphs.",
      multiline: true,
    },
    button: { label: "Button", default: "Open the team hub" },
    footer_note: { label: "Why they got it", default: "You're getting this because you sent your shakilxvs team profile for approval." },
  },
  ["first", "name", "what"],
);

/** To the member when they send their profile (or changes) for approval. */
export default function ProfileSubmitted({ name, what, url }: ProfileSubmittedProps) {
  const t = copyFor("profile-submitted", TEXT);
  const v = { first: name.split(/\s+/)[0] || name, name, what };
  return (
    <EmailLayout illustration={"profile"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("body", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <TextLink href={url}>{t("button", v)}</TextLink>
    </EmailLayout>
  );
}

ProfileSubmitted.PreviewProps = {
  name: "Rafi Hasan",
  what: "profile changes",
  url: "https://shakilxvs.com/hub/profile",
} satisfies ProfileSubmittedProps;
