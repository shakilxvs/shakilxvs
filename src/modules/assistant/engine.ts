import { streamText, type LanguageModel, type ModelMessage } from "ai";
import type { Db } from "@/lib/db";
import { AnswerGuard, classify, contextBlock, fallbackText, isOffTopic, START_PROJECT_URL, systemPrompt, type Intent } from "./guard";
import { describeProviderError } from "./provider";
import type { AssistantTurn } from "./schema";
import { search, tokenize, type SearchHit, type SearchIndex } from "./search";
import { appendTurns, recordUsage, reserveModelAnswer, type AssistantSettings } from "./store";

/**
 * One assistant turn, end to end, as a stream of NDJSON events for the widget:
 *   {"type":"meta", mode, intent, lead, sources}   first, always
 *   {"type":"text", delta}                         the answer, checked sentence by sentence
 *   {"type":"meta", mode:"fallback", ...}          only if the model failed before any text
 *   {"type":"done", links}
 * The model is used only when one is configured, the database can hold the daily cap, the cap
 * has room, and the question is on-topic. Everything else is answered from site search.
 */

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type Source = { title: string; url: string; excerpt: string; kind: string };

export type ChatEvent =
  | { type: "meta"; mode: "llm" | "fallback"; intent: Intent; lead: boolean; sources: Source[]; handoff: { label: string; url: string } }
  | { type: "text"; delta: string }
  | { type: "done"; links: string[] };

export type EngineDeps = {
  index: SearchIndex;
  /** null: no provider configured (site search only). */
  model: LanguageModel | null;
  /** null: no database (seed content): no cap can be enforced, so the model is never called. */
  db: Db | null;
  settings: AssistantSettings;
  sessionId: string;
  ipHash: string;
  /** e.g. https://shakilxvs.com: absolute links to it count as site links. */
  siteOrigin?: string;
  now?: Date;
  /** Test hook / route abort. */
  abortSignal?: AbortSignal;
};

const handoff = (deps: EngineDeps) => ({ label: deps.settings.copy.handoffLabel, url: START_PROJECT_URL });

/** "/work/x", "https://host/work/x/" and "/work/x#y" all normalise to "/work/x" for same-site URLs. */
export function normaliseUrl(url: string, siteOrigin?: string): string {
  let u = url.trim().replace(/[#?].*$/, "");
  if (siteOrigin && u.startsWith(siteOrigin)) u = u.slice(siteOrigin.length) || "/";
  if (u.length > 1) u = u.replace(/\/$/, "");
  return u;
}

/** Retrieval query: the latest message, plus the previous one when the latest is a short follow-up. */
export function retrievalQuery(messages: ChatMessage[]): string {
  const users = messages.filter((m) => m.role === "user").map((m) => m.content);
  const last = users.at(-1) ?? "";
  if (tokenize(last).length < 3 && users.length > 1) return `${users.at(-2)} ${last}`;
  return last;
}

function toSources(hits: SearchHit[]): Source[] {
  return hits.map((h) => ({ title: h.doc.title, url: h.doc.url, excerpt: h.excerpt, kind: h.doc.kind }));
}

export function runChat(messages: ChatMessage[], deps: EngineDeps): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (ev: ChatEvent) => controller.enqueue(enc.encode(`${JSON.stringify(ev)}\n`));
      try {
        await chat(messages, deps, send);
      } catch (err) {
        console.error(JSON.stringify({ event: "assistant.failed", name: (err as Error)?.name ?? null }));
        send({ type: "text", delta: "Sorry, something went wrong on our side. You can still reach us through the contact page." });
        send({ type: "done", links: [] });
      } finally {
        controller.close();
      }
    },
  });
}

export async function chat(messages: ChatMessage[], deps: EngineDeps, send: (ev: ChatEvent) => void): Promise<void> {
  const now = deps.now ?? new Date();
  const question = messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
  const intent = classify(question);
  const hits = search(deps.index, retrievalQuery(messages), { limit: 4 });
  const sources = toSources(hits);
  const known = new Set(deps.index.docs.map((d) => normaliseUrl(d.url, deps.siteOrigin)));
  known.add(START_PROJECT_URL);

  let mode: "llm" | "fallback" = "fallback";
  let reason: Parameters<typeof fallbackText>[2] = "no-model";
  if (intent === "injection") reason = "injection";
  else if (intent === "question" && isOffTopic(hits)) reason = "offtopic";
  else if (intent === "question" && deps.model && deps.db) {
    if (await reserveModelAnswer(deps.db, deps.settings.dailyCap, now)) mode = "llm";
    else reason = "cap";
  }

  const lead = intent === "lead";
  send({ type: "meta", mode, intent, lead, sources: intent === "greeting" ? [] : sources, handoff: handoff(deps) });

  let answer = "";
  let links: string[] = [];
  if (mode === "llm") {
    const r = await modelAnswer(messages, hits, deps, known, send, now);
    answer = r.text;
    links = r.links;
    if (!r.ok) {
      mode = "fallback";
      reason = "error";
    }
  }
  if (mode === "fallback") {
    answer = fallbackText(intent, hits, reason, deps.settings.copy);
    send({ type: "text", delta: answer });
    links = intent === "greeting" ? [] : sources.map((s) => s.url);
    if (deps.db) await recordUsage(deps.db, { kind: "fallback" }, now);
  }
  send({ type: "done", links });

  if (deps.db && deps.settings.logConversations) {
    const at = now.toISOString();
    const turns: AssistantTurn[] = [
      { role: "user", content: question, at },
      { role: "assistant", content: answer, mode, links, at },
    ];
    try {
      await appendTurns(deps.db, { id: deps.sessionId, ipHash: deps.ipHash, turns, retentionDays: deps.settings.retentionDays }, now);
    } catch (err) {
      console.error(JSON.stringify({ event: "assistant.log_failed", code: (err as { code?: string })?.code ?? null }));
    }
  }
}

/**
 * Streams the model's answer through the guard. On a provider error before any text, returns
 * ok:false (the caller answers from search instead and re-sends meta). After text has gone out,
 * the partial answer stands and a short note is appended.
 */
async function modelAnswer(
  messages: ChatMessage[],
  hits: SearchHit[],
  deps: EngineDeps,
  known: Set<string>,
  send: (ev: ChatEvent) => void,
  now: Date,
): Promise<{ ok: boolean; text: string; links: string[] }> {
  const context = contextBlock(hits, (u) => u);
  const guard = new AnswerGuard({
    isKnownUrl: (u) => known.has(normaliseUrl(u, deps.siteOrigin)),
    contextText: hits.map((h) => `${h.doc.summary} ${h.doc.text}`).join("\n"),
  });
  const history: ModelMessage[] = messages.slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));

  let out = "";
  let failure: unknown = null;
  const result = streamText({
    model: deps.model!,
    instructions: systemPrompt({ context, startUrl: START_PROJECT_URL, instructions: deps.settings.copy.instructions }),
    messages: history,
    maxOutputTokens: deps.settings.maxOutputTokens,
    temperature: 0.2,
    maxRetries: 0,
    timeout: { totalMs: 25_000, firstChunkMs: 10_000 },
    abortSignal: deps.abortSignal,
    onError: () => {},
  });
  try {
    for await (const part of result.fullStream) {
      if (part.type === "text-delta") {
        const checked = guard.push(part.text);
        if (checked) {
          out += checked;
          send({ type: "text", delta: checked });
        }
      } else if (part.type === "error") {
        failure = part.error;
        break;
      }
    }
  } catch (err) {
    failure = err;
  }

  if (failure) {
    if (deps.db) await recordUsage(deps.db, { kind: "error", reason: describeProviderError(failure) }, now);
    const rest = guard.flush();
    if (!out && !rest) {
      // Nothing reached the visitor: switch to the search answer.
      send({ type: "meta", mode: "fallback", intent: "question", lead: false, sources: toSources(hits), handoff: handoff(deps) });
      return { ok: false, text: "", links: [] };
    }
    const tail = `${rest}${rest ? " " : ""}(The answer was cut short; the pages below have the details.)`;
    out += tail;
    send({ type: "text", delta: tail });
    return { ok: true, text: out, links: [...guard.links] };
  }

  const rest = guard.flush();
  if (rest) {
    out += rest;
    send({ type: "text", delta: rest });
  }
  if (!out.trim()) {
    send({ type: "meta", mode: "fallback", intent: "question", lead: false, sources: toSources(hits), handoff: handoff(deps) });
    return { ok: false, text: "", links: [] };
  }
  if (deps.db) {
    const usage = await Promise.resolve(result.totalUsage).catch(() => null);
    if (usage) await recordUsage(deps.db, { kind: "tokens", input: usage.inputTokens ?? 0, output: usage.outputTokens ?? 0 }, now);
  }
  return { ok: true, text: out, links: [...guard.links] };
}
