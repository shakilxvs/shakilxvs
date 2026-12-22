import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rateLimit, resetRateLimits } from "@/modules/forms/rate-limit";
import { verifyTurnstile } from "@/modules/forms/turnstile";

const botid = vi.hoisted(() => ({ isBot: true }));
vi.mock("botid/server", () => ({ checkBotId: vi.fn(async () => ({ isBot: botid.isBot })) }));

describe("rate limit", () => {
  beforeEach(() => resetRateLimits());

  it("allows the budget, then blocks until the window ends", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 60_000, t + i).ok).toBe(true);
    const blocked = rateLimit("k", 3, 60_000, t + 10);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBe(60);
    expect(rateLimit("k", 3, 60_000, t + 60_000).ok).toBe(true);
  });

  it("counts keys separately", () => {
    expect(rateLimit("a", 1, 1000, 0).ok).toBe(true);
    expect(rateLimit("b", 1, 1000, 0).ok).toBe(true);
    expect(rateLimit("a", 1, 1000, 1).ok).toBe(false);
  });
});

describe("turnstile", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
    vi.unstubAllGlobals();
  });

  it("skips the check when keys are missing outside production", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    process.env.VERCEL_ENV = "preview";
    expect(await verifyTurnstile(null)).toEqual({ ok: true, skipped: true });
  });

  it("uses BotID in production when Turnstile keys are missing", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    process.env.VERCEL_ENV = "production";
    botid.isBot = true;
    expect(await verifyTurnstile("x")).toEqual({ ok: false, reason: "bot-detected" });
    botid.isBot = false;
    expect(await verifyTurnstile(null)).toEqual({ ok: true });
  });

  it("needs a token once configured, and trusts siteverify", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret";
    expect(await verifyTurnstile(null)).toEqual({ ok: false, reason: "missing-token" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: true }))));
    expect(await verifyTurnstile("tok", "1.2.3.4")).toEqual({ ok: true });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: false }))));
    expect((await verifyTurnstile("tok")).ok).toBe(false);
  });
});
