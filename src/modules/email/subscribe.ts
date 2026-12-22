import "server-only";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { siteUrl } from "@/lib/site-url";
import { audit } from "@/modules/audit";
import { sendEmail } from "./index";
import type { SubscriberSource } from "./schema";
import { CONFIRM_DAYS, requestSubscription } from "./subscribers";

/**
 * Starts a double opt-in: stores a pending subscriber and emails the confirm link.
 * Never throws (callers run it after the response); logs codes only, never the address.
 */
export async function startSubscription(input: { email: string; name?: string; source: SubscriberSource; sourceRef?: string }) {
  try {
    const db = getDb();
    const outcome = await requestSubscription(db, env().authSecret, input);
    if (outcome.kind === "confirm") {
      await sendEmail({
        template: "subscribe-confirm",
        to: input.email,
        props: {
          name: input.name?.split(" ")[0] || undefined,
          url: `${siteUrl()}/subscribe/confirm?t=${outcome.token}`,
          expiresInDays: CONFIRM_DAYS,
        },
        tags: { kind: "subscription", source: input.source },
      });
    }
    await audit(db, { action: "subscriber.request", entity: "subscriber", entityId: outcome.id, diff: { source: input.source, sent: outcome.kind === "confirm" } });
    return outcome.kind;
  } catch (err) {
    const e = err as { code?: string; cause?: { code?: string }; name?: string };
    console.error(JSON.stringify({ event: "subscriber.request_failed", source: input.source, code: e?.cause?.code ?? e?.code ?? e?.name ?? null }));
    return "error" as const;
  }
}
