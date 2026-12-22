import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/modules/assistant/store";
import { resetRateLimits } from "@/modules/forms/rate-limit";
import { index } from "../support/assistant-fixtures";

// The route on its own: seed content (no database), in-memory rate limits, no provider.
const state = vi.hoisted(() => {
  process.env.CONTENT_SOURCE = "seed";
  delete process.env.ASSISTANT_PROVIDER;
  delete process.env.CLOUDFLARE_AI_ACCOUNT_ID;
  return { ip: "203.0.113.7", enabled: true };
});
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": state.ip }) }));
vi.mock("@/modules/assistant/server", () => ({
  getAssistantConfig: async () => ({ ...DEFAULT_SETTINGS, enabled: state.enabled }),
  getAssistantIndex: async () => index(),
  hashIp: () => "hash",
}));

const { POST } = await import("@/app/api/assistant/chat/route");

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("http://localhost/api/assistant/chat", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", ...headers } }));
const q = (content: string, sessionId = randomUUID()) => ({ sessionId, messages: [{ role: "user", content }] });

beforeEach(() => {
  resetRateLimits();
  state.enabled = true;
  state.ip = `203.0.113.${Math.floor(Math.random() * 250)}`;
});

describe("POST /api/assistant/chat", () => {
  it("streams NDJSON in fallback mode", async () => {
    const res = await post(q("Do you build mobile apps?"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/ndjson/);
    const lines = (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
    expect(lines[0]).toMatchObject({ type: "meta", mode: "fallback" });
    expect(lines.at(-1).type).toBe("done");
  });

  it("rejects bad bodies", async () => {
    expect((await post({ sessionId: "nope", messages: [] })).status).toBe(400);
    expect((await post(q("x".repeat(501)))).status).toBe(400);
    expect((await post({ sessionId: randomUUID(), messages: [{ role: "assistant", content: "hi" }] })).status).toBe(400);
    expect((await post(q("hi"), { "content-length": "40000" })).status).toBe(413);
  });

  it("is off when disabled in admin", async () => {
    state.enabled = false;
    expect((await post(q("hello"))).status).toBe(503);
  });

  it("limits each IP to 20 questions per 10 minutes", async () => {
    for (let i = 0; i < 20; i++) expect((await post(q("hello"))).status).toBe(200);
    const res = await post(q("hello"));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("limits each chat session to 60 questions a day across IPs", async () => {
    const sid = randomUUID();
    for (let i = 0; i < 60; i++) {
      state.ip = `198.51.100.${i}`;
      expect((await post(q("hello", sid))).status).toBe(200);
    }
    state.ip = "198.51.100.200";
    expect((await post(q("hello", sid))).status).toBe(429);
  });
});
