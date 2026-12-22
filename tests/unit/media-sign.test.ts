import { describe, expect, it, vi } from "vitest";
import { MEDIA_FORMATS, signParams } from "@/modules/media/cloudinary";

// QA (docs/QA-ADMIN.md): the admin upload signature must pin the allowed formats.

vi.mock("@/modules/admin/context", () => ({ requireAdmin: async () => ({ actorId: "a" }) }));
vi.mock("@/modules/admin/write", () => ({ auditAdmin: async () => undefined }));
vi.mock("@/modules/media/config", () => ({
  mediaConfig: () => ({ cloud: "demo", folder: "site", apiKey: "k", apiSecret: "s", uploads: true }),
}));

describe("admin media upload signature", () => {
  it("signs the allowed formats with the folder and timestamp", async () => {
    const { POST } = await import("@/app/api/admin/media/sign/route");
    const res = await POST();
    const body = (await res.json()) as Record<string, string | number>;
    expect(body.allowedFormats).toBe(MEDIA_FORMATS);
    expect(MEDIA_FORMATS.split(",")).not.toContain("html");
    expect(body.signature).toBe(
      signParams({ allowed_formats: MEDIA_FORMATS, folder: "site", timestamp: body.timestamp }, "s"),
    );
    // Without the formats the signature no longer matches, so they can't be dropped.
    expect(body.signature).not.toBe(signParams({ folder: "site", timestamp: body.timestamp }, "s"));
  });
});
