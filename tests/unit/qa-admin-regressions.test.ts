import { describe, expect, it, vi } from "vitest";
import { deleteProof } from "@/modules/payments/proof-file";

// Regressions from the pre-launch admin QA (docs/QA-ADMIN.md).

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => undefined }));

describe("pay proof upload", () => {
  it("stops reading a body with no Content-Length once it passes the size cap", async () => {
    const { POST } = await import("@/app/api/pay/[ref]/proof/route");
    let pulled = 0;
    const body = new ReadableStream({
      pull(c) {
        pulled++;
        if (pulled > 200) return c.close();
        c.enqueue(new Uint8Array(64 * 1024));
      },
    });
    const req = new Request("http://localhost/api/pay/aaaaaaaaaaaaaaaaaaaaaaaa/proof", { method: "POST", body, duplex: "half" } as RequestInit);
    const res = await POST(req as never, { params: Promise.resolve({ ref: "aaaaaaaaaaaaaaaaaaaaaaaa" }) });
    expect(res.status).toBe(413);
    // 4 MB + 64 KB is 65 chunks of 64 KB; it gave up long before the 12.5 MB on offer.
    expect(pulled).toBeLessThan(80);
  });

  it("deletes a refused proof as a private (authenticated) image", async () => {
    const calls: { url: string; body: URLSearchParams }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body as URLSearchParams });
      return new Response(JSON.stringify({ result: "ok" }));
    }) as unknown as typeof fetch;
    const ok = await deleteProof({ cloud: "demo", apiKey: "k", apiSecret: "s", folder: "f" }, "f/payment-proofs/proof-1", fake);
    expect(ok).toBe(true);
    expect(calls[0].url).toBe("https://api.cloudinary.com/v1_1/demo/image/destroy");
    expect(calls[0].body.get("public_id")).toBe("f/payment-proofs/proof-1");
    expect(calls[0].body.get("type")).toBe("authenticated");
    expect(calls[0].body.get("signature")).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe("applicant uploads are checked against what Cloudinary stored", async () => {
  const { confirmStoredUploads } = await import("@/modules/recruitment/applications");
  const { signApplicantUpload } = await import("@/modules/recruitment/uploads");
  const { fieldName } = await import("@/modules/recruitment/form-schema");
  const KEYS = { cloud: "demo", apiKey: "123", apiSecret: "s3cret", folder: "shakilxvs" };
  const fields = [{ key: "cv", type: "file", label: "CV", help: "", required: true, options: [], config: { accept: "documents", maxMb: 5 } }] as const;
  const upload = () => ({ ticket: "t".repeat(20), publicId: "shakilxvs/applications/x", version: 1, signature: "a".repeat(40), resourceType: "raw" as const, format: "pdf", bytes: 1, name: "cv.pdf" });
  const stored = (over: Record<string, unknown>) =>
    (async () => new Response(JSON.stringify({ asset_id: "a1", public_id: "shakilxvs/applications/x", bytes: 1000, format: "pdf", type: "authenticated", resource_type: "raw", ...over }))) as unknown as typeof fetch;
  const run = (u: ReturnType<typeof upload>, f: typeof fetch) => confirmStoredUploads(fields as never, { [fieldName("cv")]: [u] }, KEYS, f);

  it("refuses a file that is really over the limit, whatever the browser said", async () => {
    expect(await run(upload(), stored({ bytes: 50 * 1024 * 1024 }))).toMatchObject({ ok: false, message: expect.stringContaining("over 5 MB") });
  });
  it("refuses a wrong real format and a public (non-authenticated) asset", async () => {
    expect(await run(upload(), stored({ format: "exe" }))).toMatchObject({ ok: false });
    expect(await run(upload(), stored({ type: "upload" }))).toMatchObject({ ok: false });
  });
  it("keeps the real size and format when the file is fine", async () => {
    const u = upload();
    expect(await run(u, stored({}))).toEqual({ ok: true });
    expect(u.bytes).toBe(1000);
  });
  it("signatures can't overwrite an existing file", () => {
    expect(signApplicantUpload(KEYS, "documents", "t".repeat(40)).fields).toMatchObject({ overwrite: "false" });
  });
});

describe("capped admin lists", () => {
  it("say when the newest LIST_CAP rows are all that is shown", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { ListCapNote } = await import("@/components/admin/ui");
    const { LIST_CAP } = await import("@/lib/admin-lists");
    expect(renderToStaticMarkup(createElement(ListCapNote, { shown: LIST_CAP - 1 }))).toBe("");
    expect(renderToStaticMarkup(createElement(ListCapNote, { shown: LIST_CAP }))).toContain(`Showing the newest ${LIST_CAP}`);
  });
});
