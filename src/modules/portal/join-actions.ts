"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { issueSignInLink } from "@/lib/auth/config";
import { getDb } from "@/lib/db";
import { clientIp, limit } from "@/modules/forms/guard";
import { revalidateContent } from "@/modules/admin/revalidate";
import { CONTENT_TAGS } from "@/modules/content/source";
import { acceptClientInvite, PortalInviteError } from "./invites";

export type ClientJoinState = { error?: string };

/**
 * Accepts a portal invite and signs the client in through Better Auth: a one-off magic link is
 * issued and verified here on the server (it never reaches the browser), so the session and its
 * cookie come from Better Auth like any other sign-in. Owner and two-factor accounts get no link
 * and go to the sign-in page instead. Rate limited per IP.
 */
export async function acceptClientInviteAction(token: string): Promise<ClientJoinState> {
  const ip = await clientIp();
  if (!(await limit(`form:client-join:${ip}`, 10, 10 * 60 * 1000)).ok) return { error: "Too many tries. Wait a few minutes and try again." };

  let email: string;
  try {
    ({ email } = await acceptClientInvite({ auth: getAuth(), db: getDb(), token }));
  } catch (err) {
    if (err instanceof PortalInviteError) return { error: err.message };
    throw err;
  }
  // The client role was granted: the public "Client login" link (people tag) may now show.
  revalidateContent(CONTENT_TAGS.people);

  let signedIn = false;
  try {
    const link = await issueSignInLink(getAuth(), email, "/portal");
    const token = link ? new URL(link).searchParams.get("token") : null;
    if (token) {
      // No callbackURL: Better Auth sets the session cookie (nextCookies) and returns instead of redirecting.
      await getAuth().api.magicLinkVerify({ query: { token }, headers: await headers() });
      signedIn = true;
    }
  } catch (err) {
    console.error(JSON.stringify({ event: "portal.sign_in_failed", error: (err as Error).name }));
  }
  redirect(signedIn ? "/portal" : `/sign-in?next=${encodeURIComponent("/portal")}`);
}
