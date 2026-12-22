import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("botid/server", () => ({ checkBotId: vi.fn() }));

const { verifyBotId } = await import("@/modules/forms/turnstile");

describe("verifyBotId", () => {
  it("lets people through", async () => {
    expect(await verifyBotId(async () => ({ isBot: false }) as never)).toEqual({ ok: true });
  });
  it("refuses bots", async () => {
    expect(await verifyBotId(async () => ({ isBot: true }) as never)).toEqual({ ok: false, reason: "bot-detected" });
  });
  it("fails closed when BotID errors", async () => {
    expect(await verifyBotId(async () => { throw new Error("no oidc"); })).toEqual({ ok: false, reason: "botid-unavailable" });
  });
});
