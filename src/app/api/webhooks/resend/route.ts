import { env } from "@/env";
import { getDb } from "@/lib/db";
import { audit } from "@/modules/audit";
import { emailStore } from "@/modules/email";
import { suppressAddress } from "@/modules/email/suppressions";
import { handleResendWebhook } from "@/modules/email/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Resend delivery events (Svix-signed). Point the Resend webhook at /api/webhooks/resend.
 * Permanent bounces and complaints also suppress the address (only its hash is stored).
 */
export async function POST(request: Request) {
  // Raw body: the signature covers the exact bytes, so it is read before any parsing.
  const body = await request.text();
  const e = env();
  const outcome = await handleResendWebhook({
    secret: e.RESEND_WEBHOOK_SECRET,
    headers: {
      id: request.headers.get("svix-id"),
      timestamp: request.headers.get("svix-timestamp"),
      signature: request.headers.get("svix-signature"),
    },
    body,
    store: emailStore(),
    suppress: async (addresses, reason, note) => {
      const db = getDb();
      for (const address of addresses) {
        const r = await suppressAddress(db, e.authSecret, { address, reason, note });
        if (r.created) await audit(db, { action: "email.suppress", entity: "email_suppression", entityId: r.id, diff: { reason, via: "webhook" } });
      }
    },
  });
  return Response.json(outcome.body, { status: outcome.status, headers: { "Cache-Control": "no-store" } });
}
