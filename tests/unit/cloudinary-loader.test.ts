import { describe, expect, it } from "vitest";
import loader, { cld, cldStatic } from "@/lib/cloudinary-loader";

const BASE = "https://res.cloudinary.com/shakilxvs/image/upload";

describe("cloudinary loader", () => {
  it("adds format, quality and width before the version", () => {
    expect(loader({ src: `${BASE}/v123/portfolio/a.png`, width: 640 })).toBe(`${BASE}/f_auto,q_auto:eco,w_640,c_limit/v123/portfolio/a.png`);
  });

  it("keeps an existing crop step before the sizing step", () => {
    expect(loader({ src: `${BASE}/c_fill,g_north,ar_4:3/v9/x.jpg`, width: 1080, quality: 70 })).toBe(
      `${BASE}/c_fill,g_north,ar_4:3/f_auto,q_70,w_1080,c_limit/v9/x.jpg`,
    );
  });

  it("handles a path without a version segment", () => {
    expect(loader({ src: `${BASE}/folder/x.jpg`, width: 390 })).toBe(`${BASE}/f_auto,q_auto:eco,w_390,c_limit/folder/x.jpg`);
  });

  it("passes other sources through with a width hint", () => {
    expect(loader({ src: "/icons/icon-192.png", width: 64 })).toBe("/icons/icon-192.png?w=64");
    expect(loader({ src: "/a.png?x=1", width: 64 })).toBe("/a.png?x=1&w=64");
  });

  it("builds stored-path URLs", () => {
    expect(cld("v1/a.jpg")).toBe(`${BASE}/v1/a.jpg`);
    expect(cld("v1/a.jpg", "c_fill,ar_1:1")).toBe(`${BASE}/c_fill,ar_1:1/v1/a.jpg`);
    expect(cldStatic("v1/a.jpg")).toBe(`${BASE}/c_fill,g_north,w_1200,h_630,f_jpg,q_auto/v1/a.jpg`);
  });
});
