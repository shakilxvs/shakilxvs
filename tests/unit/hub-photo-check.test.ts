import { describe, expect, it } from "vitest";
import { checkHubPhoto, HUB_PHOTO_MAX_BYTES } from "@/modules/people/photo-check";

const cfg = { cloud: "demo", apiKey: "key", apiSecret: "secret", folder: "sx" };
const ID = "sx/team/u1-1700000000";

function fakeCloudinary(bytes: number | "down" | "missing") {
  const calls: { url: string; method: string; body?: string }[] = [];
  const impl = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), method: init?.method ?? "GET", body: init?.body ? String(init.body) : undefined });
    if (String(url).endsWith("/image/destroy")) return Response.json({ result: "ok" });
    if (bytes === "down") return new Response("oops", { status: 500 });
    if (bytes === "missing") return new Response("{}", { status: 404 });
    return Response.json({ asset_id: "a1", public_id: ID, bytes, format: "jpg", version: 1, resource_type: "image", type: "upload" });
  }) as typeof fetch;
  return { impl, calls };
}

describe("hub photo size cap (server side)", () => {
  it("accepts a photo up to 5 MB, read from Cloudinary's public (upload) store", async () => {
    const { impl, calls } = fakeCloudinary(HUB_PHOTO_MAX_BYTES);
    expect(await checkHubPhoto(cfg, ID, impl)).toEqual({ ok: true });
    expect(calls[0].url).toBe(`https://api.cloudinary.com/v1_1/demo/resources/image/upload/sx/team/u1-1700000000`);
  });

  it("refuses and deletes a photo over 5 MB, whatever the browser said", async () => {
    const { impl, calls } = fakeCloudinary(HUB_PHOTO_MAX_BYTES + 1);
    expect(await checkHubPhoto(cfg, ID, impl)).toEqual({ ok: false, message: "Photos must be 5 MB or smaller. Choose a smaller one." });
    const destroy = calls.find((c) => c.url.endsWith("/image/destroy"));
    expect(destroy?.method).toBe("POST");
    expect(new URLSearchParams(destroy?.body).get("type")).toBe("upload");
  });

  it("asks to retry when Cloudinary can't be reached, and to re-upload when the photo is missing", async () => {
    expect(await checkHubPhoto(cfg, ID, fakeCloudinary("down").impl)).toMatchObject({ ok: false, message: expect.stringMatching(/couldn't check/) });
    expect(await checkHubPhoto(cfg, ID, fakeCloudinary("missing").impl)).toMatchObject({ ok: false, message: expect.stringMatching(/Upload it again/) });
  });
});
