import { afterEach, describe, expect, it, vi } from "vitest";
import {
  e164,
  KLAVIYO_REVISION,
  klaviyoProfileBody,
  pushKlaviyoProfile,
  pushKlaviyoProfiles,
  queueKlaviyoSync,
  syncable,
  type KlaviyoContact,
} from "@/modules/contacts/klaviyo";

// Contacts → Klaviyo profiles (client API). fetch is always mocked: nothing leaves the machine.

const ana: KlaviyoContact = { email: "ana@example.com", name: "Ana Maria Lopez", phone: "+1 (415) 555-0142", type: "applicant", source: "application" };

function okFetch(status = 202) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(null, { status }));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("klaviyoProfileBody", () => {
  it("builds the JSON:API profile with name parts, E.164 phone and the two properties", () => {
    expect(klaviyoProfileBody(ana)).toEqual({
      data: {
        type: "profile",
        attributes: {
          email: "ana@example.com",
          first_name: "Ana",
          last_name: "Maria Lopez",
          phone_number: "+14155550142",
          properties: { "Contact Type": "Applicant", Source: "Application" },
        },
      },
    });
  });

  it("maps every type to the exact label Klaviyo segments filter on", () => {
    const label = (type: KlaviyoContact["type"]) => klaviyoProfileBody({ ...ana, type }).data.attributes.properties["Contact Type"];
    expect(label("general")).toBe("General");
    expect(label("applicant")).toBe("Applicant");
    expect(label("client")).toBe("Client");
  });

  it("leaves out a blank name and a phone that is not E.164, and never sets consent", () => {
    const body = klaviyoProfileBody({ email: "bo@example.com", name: "", phone: "0171 000111", type: "general", source: "contact" });
    expect(body.data.attributes).toEqual({ email: "bo@example.com", properties: { "Contact Type": "General", Source: "Contact form" } });
    expect(JSON.stringify(body)).not.toMatch(/subscri|consent/i);
  });
});

describe("e164", () => {
  it("accepts + and 8–15 digits, ignoring spaces, dashes, dots and brackets", () => {
    expect(e164("+880 1711-000111")).toBe("+8801711000111");
    expect(e164("+44 (0)7700.900123")).toBe("+4407700900123");
    expect(e164("+1 555")).toBeUndefined();
    expect(e164("415 555 0142")).toBeUndefined();
    expect(e164("+0123456789")).toBeUndefined();
    expect(e164("")).toBeUndefined();
    expect(e164(null)).toBeUndefined();
  });
});

describe("pushKlaviyoProfile", () => {
  it("POSTs to the client profiles endpoint with the site id, revision and JSON:API type", async () => {
    const f = okFetch();
    expect(await pushKlaviyoProfile(ana, { siteId: "UqbF6Z", fetchImpl: f as unknown as typeof fetch })).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://a.klaviyo.com/client/profiles/?company_id=UqbF6Z");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ revision: KLAVIYO_REVISION, "content-type": "application/vnd.api+json" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init?.body))).toEqual(klaviyoProfileBody(ana));
  });

  it("never throws: an error status or a timeout is logged without the address", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await pushKlaviyoProfile(ana, { siteId: "UqbF6Z", fetchImpl: okFetch(400) as unknown as typeof fetch })).toBe(false);
    const slow = vi.fn((_u: unknown, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason))));
    expect(await pushKlaviyoProfile(ana, { siteId: "UqbF6Z", fetchImpl: slow as unknown as typeof fetch, timeoutMs: 20 })).toBe(false);
    expect(log).toHaveBeenCalledTimes(2);
    const lines = log.mock.calls.map((c) => JSON.parse(String(c[0])));
    expect(lines[0]).toMatchObject({ event: "klaviyo.sync_failed", status: 400 });
    expect(lines[1]).toMatchObject({ event: "klaviyo.sync_failed", code: "TimeoutError" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("ana@example.com");
  });
});

describe("pushKlaviyoProfiles", () => {
  it("pushes one at a time, pausing between calls to keep the pace, and counts failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let n = 0;
    const f = vi.fn(async () => new Response(null, { status: ++n === 2 ? 500 : 202 }));
    const sleep = vi.fn(async () => undefined);
    const list = ["a", "b", "c"].map((x) => ({ ...ana, email: `${x}@example.com` }));
    expect(await pushKlaviyoProfiles(list, { siteId: "UqbF6Z", fetchImpl: f as unknown as typeof fetch, perSecond: 3, sleep })).toEqual({ ok: 2, failed: 1 });
    expect(f).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    for (const [ms] of sleep.mock.calls as unknown as [number][]) expect(ms).toBeGreaterThan(300);
  });
});

describe("queueKlaviyoSync", () => {
  it("does nothing when sync is off (local, e2e and previews)", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    queueKlaviyoSync([ana], { enabled: false, siteId: "UqbF6Z" });
    await new Promise((r) => setTimeout(r, 10));
    expect(f).not.toHaveBeenCalled();
  });

  it("returns at once and syncs in the background when on", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    expect(queueKlaviyoSync([ana], { enabled: true, siteId: "UqbF6Z" })).toBeUndefined();
    await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String((f.mock.calls[0] as [string, RequestInit])[1].body)).data.attributes.properties["Contact Type"]).toBe("Applicant");
  });
});

describe("held contacts (Admin only)", () => {
  const held: KlaviyoContact = { ...ana, email: "held@example.com", hold: true };
  const sentEmails = (f: ReturnType<typeof okFetch>) => f.mock.calls.map((c) => JSON.parse(String((c as [string, RequestInit])[1].body)).data.attributes.email);

  it("syncable drops them and keeps the rest in order", () => {
    expect(syncable([held, ana, { ...ana, email: "b@example.com", hold: false }]).map((c) => c.email)).toEqual(["ana@example.com", "b@example.com"]);
  });

  it("pushKlaviyoProfile never sends one", async () => {
    const f = okFetch();
    expect(await pushKlaviyoProfile(held, { siteId: "UqbF6Z", fetchImpl: f as unknown as typeof fetch })).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it("pushKlaviyoProfiles skips them without counting a failure", async () => {
    const f = okFetch();
    const sleep = vi.fn(async () => undefined);
    expect(await pushKlaviyoProfiles([held, ana, held], { siteId: "UqbF6Z", fetchImpl: f as unknown as typeof fetch, sleep })).toEqual({ ok: 1, failed: 0 });
    expect(sentEmails(f)).toEqual(["ana@example.com"]);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("queueKlaviyoSync sends only the others, and nothing when all are held", async () => {
    const f = okFetch();
    vi.stubGlobal("fetch", f);
    queueKlaviyoSync([held], { enabled: true, siteId: "UqbF6Z" });
    await new Promise((r) => setTimeout(r, 10));
    expect(f).not.toHaveBeenCalled();
    queueKlaviyoSync([held, ana], { enabled: true, siteId: "UqbF6Z" });
    await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    expect(sentEmails(f)).toEqual(["ana@example.com"]);
  });
});
