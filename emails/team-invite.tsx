import { Cta, EmailLayout, Facts, P, RawLink, Small } from "./_components/layout";

export type TeamInviteProps = {
  name?: string;
  inviterName: string;
  role: string;
  url: string;
  expiresInDays: number;
  /** Set when the invite follows a hire from careers: the email congratulates them first. */
  hired?: { ref?: string };
};

/** Invite to join the team hub. The link carries a single-use token. */
export default function TeamInvite({ name, inviterName, role, url, expiresInDays, hired }: TeamInviteProps) {
  return (
    <EmailLayout
      preview={hired ? `Congratulations: you're joining shakilxvs as ${role}.` : `${inviterName} invited you to join shakilxvs as ${role}.`}
      heading={hired ? (name ? `Congratulations, ${name}!` : "Congratulations!") : name ? `${name}, you're invited to the team` : "You're invited to the team"}
      footerNote={hired ? "You're getting this because you applied to shakilxvs and we'd like you on the team." : "You're getting this because a shakilxvs admin invited this address."}
    >
      {hired ? (
        <>
          <P>You got the {role} role. We loved your application and we&apos;re glad you&apos;re joining us.</P>
          <P>Accept the invite to set up your account and your team profile. Once we approve your profile, you&apos;re in the team hub and on the team page.</P>
        </>
      ) : (
        <P>{inviterName} invited you to join shakilxvs. Accept to set up your account and team profile.</P>
      )}
      <Facts
        items={[
          ["Role", role],
          ["Invited by", inviterName],
          ...(hired?.ref ? ([["Your application", hired.ref]] as [string, string][]) : []),
          ["Link expires", `in ${expiresInDays} days`],
        ]}
      />
      <Cta href={url}>Accept invite</Cta>
      <RawLink href={url} />
      <Small>
        {hired
          ? "If the link runs out before you use it, reply to this email and we'll send a new one."
          : "If you weren't expecting this, you can ignore it. The invite expires on its own."}
      </Small>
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
