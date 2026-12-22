import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, FormMessage } from "@/components/auth/auth-card";
import { getDb } from "@/lib/db";
import { SITE } from "@/lib/site";
import { findClientInvite } from "@/modules/portal/invites";
import { acceptClientInviteAction } from "@/modules/portal/join-actions";
import { ClientJoinForm } from "./client-join-form";

export const metadata: Metadata = { title: "Client portal invite", robots: { index: false }, referrer: "no-referrer" };

const MESSAGES = {
  accepted: "This invite has already been used. Sign in with a link sent to your email.",
  revoked: "This invite was cancelled. Ask for a new one.",
  expired: "This invite has expired (they last 72 hours). Ask for a new one.",
  invalid: "This invite link isn't valid. Check you copied all of it, or ask for a new one.",
} as const;

/** Opening the link never uses it: the client presses Accept (email scanners only fetch the page). */
export default async function ClientJoinPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const found = await findClientInvite(getDb(), token);

  if (!found || found.state !== "open") {
    const msg = MESSAGES[found?.state === "accepted" || found?.state === "revoked" || found?.state === "expired" ? found.state : "invalid"];
    return (
      <AuthCard title="Client portal" lead="Portal invites work once and expire after 72 hours.">
        <div className="flex flex-col gap-5">
          <FormMessage tone="error">{msg}</FormMessage>
          {found?.state === "accepted" ? (
            <Link href="/sign-in?next=/portal" className="btn bp">
              Sign in
            </Link>
          ) : (
            <a href={`mailto:${SITE.email}?subject=${encodeURIComponent("New portal invite")}`} className="btn bs">
              Email {SITE.email}
            </a>
          )}
        </div>
      </AuthCard>
    );
  }

  const first = found.clientName.split(/\s+/)[0];
  return (
    <AuthCard
      title={`Welcome${first ? `, ${first}` : ""}`}
      lead={`Your ${SITE.name} client portal${found.company ? ` for ${found.company}` : ""}: your invoices, pay links and projects in one place.`}
    >
      <ClientJoinForm action={acceptClientInviteAction.bind(null, token)} email={found.invite.email} />
    </AuthCard>
  );
}
