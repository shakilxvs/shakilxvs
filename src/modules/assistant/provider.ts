import "server-only";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { gateway, type LanguageModel } from "ai";

/**
 * The model behind the assistant, chosen by env so it can be swapped without code changes.
 * Every option is free and capped; with none configured the assistant runs on site search alone.
 *
 * - `cloudflare` (default when its two variables are set): Workers AI on the Workers Free plan,
 *   10,000 neurons a day, and requests fail past that (no billing on the Free plan, no card).
 *   Only `@cf/` models are accepted: the same endpoint routes third-party models through
 *   Cloudflare's paid Unified Billing, so anything else counts as "not configured".
 * - `gateway`: Vercel AI Gateway on its monthly free credit, authenticated by the deployment's
 *   OIDC token (no secret). Without purchased credits it returns 402 instead of billing.
 * - `openai-compatible`: any free OpenAI-style endpoint (Groq, OpenRouter `:free`, ...).
 * - `none`: no model. Site search answers, plus the "Start a project" handoff.
 */

export const PROVIDER_IDS = ["none", "cloudflare", "gateway", "openai-compatible"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export type ProviderInfo = {
  id: ProviderId;
  label: string;
  model: string;
  configured: boolean;
  /** Why it is not usable, in words safe to show in admin (never a value). */
  reason?: string;
};

type Env = Record<string, string | undefined>;

const DEFAULT_MODELS: Record<Exclude<ProviderId, "none">, string> = {
  cloudflare: "@cf/meta/llama-3.1-8b-instruct-fp8-fast",
  gateway: "openai/gpt-5-nano",
  "openai-compatible": "",
};

const LABELS: Record<ProviderId, string> = {
  none: "None (site search only)",
  cloudflare: "Cloudflare Workers AI (free plan)",
  gateway: "Vercel AI Gateway (free credit)",
  "openai-compatible": "OpenAI-compatible endpoint",
};

/** Which provider the env selects. Unset: Cloudflare when its variables exist, else none. */
export function providerId(env: Env = process.env): ProviderId {
  const raw = (env.ASSISTANT_PROVIDER ?? "").trim().toLowerCase();
  if ((PROVIDER_IDS as readonly string[]).includes(raw)) return raw as ProviderId;
  if (raw) return "none"; // unknown value: fail closed (providerInfo says why)
  if (env.CLOUDFLARE_AI_ACCOUNT_ID && env.CLOUDFLARE_AI_API_TOKEN) return "cloudflare";
  return "none";
}

export function providerInfo(env: Env = process.env): ProviderInfo {
  const id = providerId(env);
  const model = id === "none" ? "" : (env.ASSISTANT_MODEL?.trim() || DEFAULT_MODELS[id]);
  const info = (configured: boolean, reason?: string): ProviderInfo => ({ id, label: LABELS[id], model, configured, reason });
  switch (id) {
    case "none":
      if (env.ASSISTANT_PROVIDER?.trim() && env.ASSISTANT_PROVIDER.trim().toLowerCase() !== "none")
        return info(false, `ASSISTANT_PROVIDER must be one of: ${PROVIDER_IDS.join(", ")}. Using site search until it is fixed.`);
      return info(false, "No model is configured. The assistant answers with links from site search.");
    case "cloudflare":
      if (!env.CLOUDFLARE_AI_ACCOUNT_ID || !env.CLOUDFLARE_AI_API_TOKEN)
        return info(false, "CLOUDFLARE_AI_ACCOUNT_ID and CLOUDFLARE_AI_API_TOKEN are both needed.");
      if (!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_AI_ACCOUNT_ID)) return info(false, "CLOUDFLARE_AI_ACCOUNT_ID is not a 32-character account id.");
      if (!model.startsWith("@cf/")) return info(false, "Only Workers AI (@cf/...) models are allowed: other models are billed.");
      return info(true);
    case "gateway":
      // On Vercel the AI SDK authenticates with the deployment's OIDC token; elsewhere it needs a key.
      if (!env.AI_GATEWAY_API_KEY && env.VERCEL !== "1") return info(false, "Runs on Vercel deployments (OIDC) or with AI_GATEWAY_API_KEY.");
      return info(true);
    case "openai-compatible":
      if (!env.ASSISTANT_BASE_URL?.startsWith("https://") || !env.ASSISTANT_API_KEY || !model)
        return info(false, "ASSISTANT_BASE_URL (https), ASSISTANT_API_KEY and ASSISTANT_MODEL are needed.");
      return info(true);
  }
}

/** The model to call, or null when none is usable. */
export function createModel(env: Env = process.env): { info: ProviderInfo; model: LanguageModel } | null {
  const info = providerInfo(env);
  if (!info.configured) return null;
  switch (info.id) {
    case "cloudflare": {
      const cf = createOpenAICompatible({
        name: "workers-ai",
        baseURL: `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_AI_ACCOUNT_ID}/ai/v1`,
        apiKey: env.CLOUDFLARE_AI_API_TOKEN,
      });
      return { info, model: cf.chatModel(info.model) };
    }
    case "gateway":
      return { info, model: gateway(info.model) };
    case "openai-compatible": {
      const p = createOpenAICompatible({ name: "assistant", baseURL: env.ASSISTANT_BASE_URL!, apiKey: env.ASSISTANT_API_KEY });
      return { info, model: p.chatModel(info.model) };
    }
    default:
      return null;
  }
}

/** The env variables each provider reads, by name. Values are never read out, only whether they are set. */
const PROVIDER_ENV: Record<ProviderId, string[]> = {
  none: ["ASSISTANT_PROVIDER"],
  cloudflare: ["ASSISTANT_PROVIDER", "ASSISTANT_MODEL", "CLOUDFLARE_AI_ACCOUNT_ID", "CLOUDFLARE_AI_API_TOKEN"],
  gateway: ["ASSISTANT_PROVIDER", "ASSISTANT_MODEL", "AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN"],
  "openai-compatible": ["ASSISTANT_PROVIDER", "ASSISTANT_MODEL", "ASSISTANT_BASE_URL", "ASSISTANT_API_KEY"],
};

/** Which of the selected provider's variables are set (names and yes/no only: never a value). */
export function providerEnv(env: Env = process.env): { name: string; set: boolean }[] {
  return PROVIDER_ENV[providerId(env)].map((name) => ({ name, set: Boolean(env[name]?.trim()) }));
}

/**
 * A short, secret-free description of a provider error for the admin status card.
 * Never includes the message body (it can echo the prompt) or headers.
 */
export function describeProviderError(err: unknown): string {
  const e = err as { statusCode?: number; name?: string; cause?: { statusCode?: number } } | null;
  const status = e?.statusCode ?? e?.cause?.statusCode;
  if (status === 402) return "402: no free credit left";
  if (status === 401 || status === 403) return `${status}: the provider refused the credentials or model`;
  if (status === 429) return "429: the provider's free quota or rate limit was reached";
  if (status && status >= 500) return `${status}: the provider had an error`;
  if (e?.name === "TimeoutError" || e?.name === "AbortError") return "Timed out";
  return status ? `HTTP ${status}` : (e?.name ?? "Unknown error").slice(0, 60);
}
