import { describe, expect, it } from "vitest";
import { createModel, describeProviderError, providerId, providerInfo } from "@/modules/assistant/provider";

const CF = { CLOUDFLARE_AI_ACCOUNT_ID: "0123456789abcdef0123456789abcdef", CLOUDFLARE_AI_API_TOKEN: "test-token" };

describe("provider selection", () => {
  it("is none with nothing set (site search only)", () => {
    expect(providerId({})).toBe("none");
    expect(providerInfo({}).configured).toBe(false);
    expect(createModel({})).toBeNull();
  });

  it("defaults to Workers AI when its two variables are set", () => {
    const info = providerInfo(CF);
    expect(info).toMatchObject({ id: "cloudflare", model: "@cf/meta/llama-3.1-8b-instruct-fp8-fast", configured: true });
    expect(createModel(CF)?.model).toBeTruthy();
  });

  it("honours ASSISTANT_PROVIDER=none even when keys exist", () => {
    expect(providerId({ ...CF, ASSISTANT_PROVIDER: "none" })).toBe("none");
  });

  it("only allows @cf/ models on Cloudflare (others go through paid Unified Billing)", () => {
    const info = providerInfo({ ...CF, ASSISTANT_MODEL: "openai/gpt-5" });
    expect(info.configured).toBe(false);
    expect(info.reason).toMatch(/@cf/);
    expect(createModel({ ...CF, ASSISTANT_MODEL: "anthropic/claude" })).toBeNull();
  });

  it("rejects a malformed account id", () => {
    expect(providerInfo({ ...CF, CLOUDFLARE_AI_ACCOUNT_ID: "abc" }).configured).toBe(false);
  });

  it("fails closed on an unknown provider name and says why", () => {
    const info = providerInfo({ ...CF, ASSISTANT_PROVIDER: "openai" });
    expect(info).toMatchObject({ id: "none", configured: false });
    expect(info.reason).toMatch(/must be one of/);
  });

  it("uses AI Gateway on Vercel without a key, or with a key elsewhere", () => {
    expect(providerInfo({ ASSISTANT_PROVIDER: "gateway" }).configured).toBe(false);
    expect(providerInfo({ ASSISTANT_PROVIDER: "gateway", VERCEL: "1" }).configured).toBe(true);
    expect(providerInfo({ ASSISTANT_PROVIDER: "gateway", AI_GATEWAY_API_KEY: "k" }).model).toBe("openai/gpt-5-nano");
  });

  it("needs an https base URL, key and model for openai-compatible", () => {
    const base = { ASSISTANT_PROVIDER: "openai-compatible", ASSISTANT_API_KEY: "k", ASSISTANT_MODEL: "m" };
    expect(providerInfo({ ...base, ASSISTANT_BASE_URL: "http://x.example/v1" }).configured).toBe(false);
    expect(providerInfo({ ...base, ASSISTANT_BASE_URL: "https://x.example/v1" }).configured).toBe(true);
  });

  it("never puts a secret in the admin reason", () => {
    for (const env of [{ ...CF, ASSISTANT_MODEL: "x/y" }, { ...CF, CLOUDFLARE_AI_ACCOUNT_ID: "bad" }])
      expect(JSON.stringify(providerInfo(env))).not.toContain("test-token");
  });
});

describe("describeProviderError", () => {
  it.each([
    [{ statusCode: 402 }, /^402/],
    [{ statusCode: 429 }, /^429/],
    [{ statusCode: 401 }, /^401/],
    [{ statusCode: 503 }, /^503/],
    [{ name: "TimeoutError" }, /time/i],
  ])("%o", (err, re) => expect(describeProviderError(err)).toMatch(re));

  it("never echoes the error message (it can contain the prompt)", () => {
    expect(describeProviderError(Object.assign(new Error("secret prompt text"), { statusCode: 400 }))).not.toContain("secret");
  });
});
