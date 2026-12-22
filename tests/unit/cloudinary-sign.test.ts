import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseCloudinaryUrl, signParams } from "@/modules/media/cloudinary";

describe("signParams", () => {
  it("matches Cloudinary's documented algorithm (sorted params + secret, SHA-1)", () => {
    // Example from https://cloudinary.com/documentation/authentication_signatures
    const sig = signParams({ timestamp: 1315060510, public_id: "sample_image", eager: "w_400,h_300,c_pad|w_260,h_200,c_crop" }, "abcd");
    const expected = createHash("sha1")
      .update("eager=w_400,h_300,c_pad|w_260,h_200,c_crop&public_id=sample_image&timestamp=1315060510abcd")
      .digest("hex");
    expect(sig).toBe(expected);
    expect(sig).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  it("skips empty params", () => {
    expect(signParams({ folder: "", timestamp: 1 }, "s")).toBe(signParams({ timestamp: 1 }, "s"));
  });
});

describe("parseCloudinaryUrl", () => {
  const cloud = "dot2ulzin";
  it("accepts our cloud and strips transformations", () => {
    expect(parseCloudinaryUrl(`https://res.cloudinary.com/${cloud}/image/upload/f_auto,q_auto/w_800/v1712/site/a.jpg`, cloud)).toEqual({
      kind: "image",
      path: "v1712/site/a.jpg",
      url: `https://res.cloudinary.com/${cloud}/image/upload/v1712/site/a.jpg`,
    });
  });
  it("accepts bare versioned paths", () => {
    expect(parseCloudinaryUrl("v1/site/b.png", cloud)?.path).toBe("v1/site/b.png");
  });
  it("refuses other clouds, other hosts and http", () => {
    expect(parseCloudinaryUrl("https://res.cloudinary.com/other/image/upload/v1/a.jpg", cloud)).toBeNull();
    expect(parseCloudinaryUrl("https://evil.example/dot2ulzin/image/upload/v1/a.jpg", cloud)).toBeNull();
    expect(parseCloudinaryUrl(`http://res.cloudinary.com/${cloud}/image/upload/v1/a.jpg`, cloud)).toBeNull();
    expect(parseCloudinaryUrl("not a url", cloud)).toBeNull();
  });
});
