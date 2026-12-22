import { z } from "zod";
import { getDb } from "@/lib/db";
import { siteUrl } from "@/lib/site-url";
import { SITE } from "@/lib/site";
import { runChat } from "@/modules/assistant/engine";
import { createModel } from "@/modules/assistant/provider";
import { getAssistantConfig, getAssistantIndex, hashIp } from "@/modules/assistant/server";
import { contentFromDb } from "@/modules/content/source";
import { clientIp, limit } from "@/modules/forms/guard";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const bodySchema = z.object({
  sessionId: z.uuid(),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1500) }))
    .min(1)
    .max(12)
    .refine((m) => m.at(-1)?.role === "user", { error: "The last message must be the visitor's." })
    .refine((m) => (m.at(-1)?.content.length ?? 0) <= 500, { error: "Keep questions under 500 characters." }),
});

/** Per IP: 20 questions per 10 minutes. Per widget session: 60 a day. */
const IP_LIMIT = { max: 20, windowMs: 10 * 60_000 };
const SESSION_LIMIT = { max: 60, windowMs: 24 * 3600_000 };

const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/assistant/chat: one visitor question, answered as an NDJSON stream (see
 * modules/assistant/engine.ts). Off in admin → 503. Over the limits → 429.
 */
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 32_000) return json(413, { error: "Too long." });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Bad request." });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return json(400, { error: parsed.error.issues[0]?.message ?? "Bad request." });

  const settings = await getAssistantConfig();
  if (!settings.enabled) return json(503, { error: "The assistant is off right now. Please use the contact page." });

  const ip = await clientIp();
  const [byIp, bySession] = await Promise.all([
    limit(`assistant:ip:${ip}`, IP_LIMIT.max, IP_LIMIT.windowMs),
    limit(`assistant:s:${parsed.data.sessionId}`, SESSION_LIMIT.max, SESSION_LIMIT.windowMs),
  ]);
  const blocked = !byIp.ok ? byIp : !bySession.ok ? bySession : null;
  if (blocked) {
    const minutes = Math.max(1, Math.ceil(blocked.retryAfterSec / 60));
    return Response.json(
      { error: `That's a lot of questions. Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}, or use the contact page.` },
      { status: 429, headers: { "Retry-After": String(blocked.retryAfterSec), "Cache-Control": "no-store" } },
    );
  }

  const db = contentFromDb() ? getDb() : null;
  const stream = runChat(parsed.data.messages, {
    index: await getAssistantIndex(),
    model: createModel()?.model ?? null,
    db,
    settings,
    site: SITE.name,
    sessionId: parsed.data.sessionId,
    ipHash: hashIp(ip),
    siteOrigin: siteUrl(),
    abortSignal: req.signal,
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
