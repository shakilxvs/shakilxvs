import { env } from "@/env";
import { emailStore } from "@/modules/email";
import { handleResendWebhook } from "@/modules/email/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Resend delivery events (Svix-signed). Point the Resend webhook at /api/webhooks/resend. */
export async function POST(request: Request) {
  // Raw body: the signature covers the exact bytes, so it is read before any parsing.
  const body = await request.text();
  const outcome = await handleResendWebhook({
    secret: env().RESEND_WEBHOOK_SECRET,
    headers: {
      id: request.headers.get("svix-id"),
      timestamp: request.headers.get("svix-timestamp"),
      signature: request.headers.get("svix-signature"),
    },
    body,
    store: emailStore(),
  });
  return Response.json(outcome.body, { status: outcome.status, headers: { "Cache-Control": "no-store" } });
}
