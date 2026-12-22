import { describe, expect, it } from "vitest";
import { CLOUD_NAME, normalizeCloudUrl } from "@/lib/cloudinary-cloud";

describe("normalizeCloudUrl", () => {
  it("rewrites the legacy cloud to the current one", () => {
    expect(normalizeCloudUrl("https://res.cloudinary.com/dot2ulzin/image/upload/v1/a.jpg")).toBe(
      `https://res.cloudinary.com/${CLOUD_NAME}/image/upload/v1/a.jpg`,
    );
  });
  it("leaves other URLs alone", () => {
    expect(normalizeCloudUrl("https://example.com/dot2ulzin/a.jpg")).toBe("https://example.com/dot2ulzin/a.jpg");
  });
});
