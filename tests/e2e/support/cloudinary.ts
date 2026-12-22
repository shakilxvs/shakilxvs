import type { Page } from "@playwright/test";

/** A 1×1 PNG, enough for the picker's file check. */
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

/**
 * Lets this page upload without real Cloudinary keys (the e2e server has none): the media library
 * is told uploads are on, the signing endpoint answers with a dummy signature, and
 * api.cloudinary.com is answered here as Cloudinary would. Nothing leaves the machine.
 */
export async function fakeCloudinary(page: Page, publicId: string, size = { width: 1200, height: 630 }) {
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() !== "POST" || !req.headers()["next-action"]) return route.fallback();
    try {
      const res = await route.fetch();
      const body = await res.text();
      if (!body.includes('"uploads":false')) return await route.fulfill({ response: res, body });
      return await route.fulfill({ response: res, body: body.replace('"uploads":false', '"uploads":true') });
    } catch {
      // The test ended while this request was in flight: nothing is waiting for it.
    }
  });
  await page.route("**/api/admin/media/sign", (route) =>
    route.fulfill({ json: { cloudName: "shakilxvs", apiKey: "e2e", folder: "site", allowedFormats: "jpg,png,webp", timestamp: 1700000000, signature: "e2e" } }),
  );
  await page.route("https://api.cloudinary.com/v1_1/*/auto/upload", (route) =>
    // The upload reports progress, so the browser sends a CORS preflight first.
    route.request().method() === "OPTIONS"
      ? route.fulfill({
          status: 204,
          headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "POST", "access-control-allow-headers": "*" },
        })
      : route.fulfill({
          headers: { "access-control-allow-origin": "*" },
          json: {
            public_id: publicId,
            version: 1700000000,
            format: "png",
            resource_type: "image",
            ...size,
            bytes: 68,
            secure_url: `https://res.cloudinary.com/shakilxvs/image/upload/v1700000000/${publicId}.png`,
          },
        }),
  );
}
