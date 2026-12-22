import { Cta, EmailLayout, Facts, P, RawLink, Small } from "./_components/layout";

export type TeamInviteProps = {
  name?: string;
  inviterName: string;
  role: string;
  url: string;
  expiresInDays: number;
};

/** Invite to join the team hub. The link carries a single-use token. */
export default function TeamInvite({ name, inviterName, role, url, expiresInDays }: TeamInviteProps) {
  return (
    <EmailLayout
      preview={`${inviterName} invited you to join shakilxvs as ${role}.`}
      heading={name ? `${name}, you're invited to the team` : "You're invited to the team"}
      footerNote="You're getting this because a shakilxvs admin invited this address."
    >
      <P>{inviterName} invited you to join shakilxvs. Accept to set up your account and team profile.</P>
      <Facts
        items={[
          ["Role", role],
          ["Invited by", inviterName],
          ["Link expires", `in ${expiresInDays} days`],
        ]}
      />
      <Cta href={url}>Accept invite</Cta>
      <RawLink href={url} />
      <Small>If you weren&apos;t expecting this, you can ignore it. The invite expires on its own.</Small>
    </EmailLayout>
  );
}

TeamInvite.PreviewProps = {
  name: "Rafi",
  inviterName: "Shakil Ahmed",
  role: "Frontend engineer",
  url: "https://shakilxvs.com/join?token=preview-token",
  expiresInDays: 7,
} satisfies TeamInviteProps;
