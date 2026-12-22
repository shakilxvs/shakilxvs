import { env } from "@/env";
import { getDb } from "@/lib/db";
import { audit } from "@/modules/audit";
import { unsubscribeHash } from "@/modules/email/subscribers";
import { verifyUnsubscribeToken } from "@/modules/email/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * RFC 8058 one-click unsubscribe (List-Unsubscribe-Post). Mail clients POST here with the
 * signed token in the URL; nothing else is needed. GET is not accepted, so link scanners
 * can't unsubscribe anyone: people who click the footer link get the /unsubscribe page.
 */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("t");
  const v = verifyUnsubscribeToken(token, env().authSecret);
  if (!v) return Response.json({ ok: false, error: "invalid_token" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const db = getDb();
  const r = await unsubscribeHash(db, v.addressHash, v.domain);
  await audit(db, { action: "email.unsubscribe", entity: "email_suppression", entityId: r.suppressionId, diff: { via: "one-click" } });
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
