import { Cta, EmailLayout, Facts, P, RawLink, Small } from "./_components/layout";

export type PortalInviteProps = {
  name?: string;
  inviterName: string;
  company?: string;
  url: string;
  expiresInDays: number;
};

/** Invite to the client portal. The link carries a single-use token; no password is ever set. */
export default function PortalInvite({ name, inviterName, company, url, expiresInDays }: PortalInviteProps) {
  return (
    <EmailLayout
      preview={`${inviterName} invited you to your shakilxvs client portal.`}
      heading={name ? `${name}, your client portal is ready` : "Your client portal is ready"}
      footerNote="You're getting this because shakilxvs invited this billing address to the client portal."
    >
      <P>See your invoices, pay links and projects with shakilxvs in one place. Accept to open it. There is no password: next time you sign in with a link sent to this address.</P>
      <Facts
        items={[
          ["Company", company],
          ["Invited by", inviterName],
          ["Link expires", `in ${expiresInDays} days`],
        ]}
      />
      <Cta href={url}>Open your portal</Cta>
      <RawLink href={url} />
      <Small>If you weren&apos;t expecting this, you can ignore it. The invite expires on its own.</Small>
    </EmailLayout>
  );
}

PortalInvite.PreviewProps = {
  name: "Nadia",
  inviterName: "Shakil Ahmed",
  company: "Waypoint Dentistry",
  url: "https://shakilxvs.com/join/client?token=preview-token",
  expiresInDays: 3,
} satisfies PortalInviteProps;
