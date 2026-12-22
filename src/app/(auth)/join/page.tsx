import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, FormMessage } from "@/components/auth/auth-card";
import { getDb } from "@/lib/db";
import { SITE } from "@/lib/site";
import { acceptTeamInvite } from "@/modules/people/join-actions";
import { findInvite } from "@/modules/people/invites";
import { JoinForm } from "./join-form";

export const metadata: Metadata = { title: "Join the team", robots: { index: false }, referrer: "no-referrer" };

const MESSAGES = {
  accepted: "This invite has already been used. Sign in with the email and password you chose.",
  revoked: "This invite was cancelled. Ask for a new one.",
  expired: "This invite has expired (they last 72 hours). Ask for a new one.",
  invalid: "This invite link isn't valid. Check you copied all of it, or ask for a new one.",
} as const;

export default async function JoinPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const found = await findInvite(getDb(), token);

  if (!found || found.state !== "open") {
    const msg = MESSAGES[found?.state === "accepted" || found?.state === "revoked" || found?.state === "expired" ? found.state : "invalid"];
    return (
      <AuthCard title="Join the team" lead="Team invites work once and expire after 72 hours.">
        <div className="flex flex-col gap-5">
          <FormMessage tone="error">{msg}</FormMessage>
          {found?.state === "accepted" ? (
            <Link href="/sign-in?next=/hub" className="btn bp">
              Sign in
            </Link>
          ) : (
            <a href={`mailto:${SITE.email}?subject=${encodeURIComponent("New team invite")}`} className="btn bs">
              Email {SITE.email}
            </a>
          )}
        </div>
      </AuthCard>
    );
  }

  const { invite } = found;
  return (
    <AuthCard
      title={`Welcome${invite.name ? `, ${invite.name.split(/\s+/)[0]}` : ""}`}
      lead={`You're invited to join ${SITE.name}${invite.role ? ` as ${invite.role}` : ""}. Choose a password, then fill in your profile. It goes live once it's approved.`}
    >
      <JoinForm action={acceptTeamInvite.bind(null, token)} name={invite.name} email={invite.email} />
    </AuthCard>
  );
}
