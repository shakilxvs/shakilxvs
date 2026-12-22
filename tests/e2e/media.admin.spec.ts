import { expect, test } from "@playwright/test";
import { autoConfirm } from "./support/confirm";

// The media page as the signed-in admin. The e2e server normally has no Cloudinary keys (uploads
// off), so the file comes in by link here; the upload path through the picker is covered in
// cms.admin.spec.ts.

/** A 1×1 PNG, served for every Cloudinary image so nothing leaves the machine. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const LINK = "https://res.cloudinary.com/shakilxvs/image/upload/v1700000001/site/e2e-media-page.png";
const NAME = "e2e-media-page.png";

test("media page: import a Cloudinary link, write its alt text inline, find it by search, remove it", async ({ page }) => {
  await autoConfirm(page);
  await page.route("https://res.cloudinary.com/**", (route) => route.fulfill({ contentType: "image/png", body: PNG }));
  await page.goto("/admin/media");

  // The import sits in a disclosure under the drop zone (already open when uploads are off).
  const link = page.getByRole("textbox", { name: "Cloudinary link" });
  if (!(await link.isVisible())) await page.getByText("Import from a Cloudinary link").click();
  await link.fill(LINK);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByText("Imported. It's first in the library.")).toBeVisible();

  // Alt text is written on the file itself and saved on Enter.
  const alt = page.getByRole("textbox", { name: `Alt text for ${NAME}` });
  await alt.fill("A lilac e2e test card");
  await alt.press("Enter");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  // The saved text is what search finds.
  await page.getByRole("searchbox", { name: "Search the library" }).fill("lilac e2e test card");
  await expect(page.getByText("1 file found")).toBeVisible();
  await expect(page.getByRole("textbox", { name: `Alt text for ${NAME}` })).toHaveValue("A lilac e2e test card");

  await page.getByRole("button", { name: `Remove ${NAME}` }).click();
  await expect(page.getByRole("textbox", { name: `Alt text for ${NAME}` })).toHaveCount(0);
  await expect(page.getByText(`Removed ${NAME} from the library.`)).toBeVisible();
});
