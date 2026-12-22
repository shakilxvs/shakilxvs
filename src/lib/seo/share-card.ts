import "server-only";
import { cldStatic } from "@/lib/cloudinary-loader";
import { getSeoDefaults } from "@/modules/settings/queries";
import { renderOg } from "./og";

/**
 * The site-wide share card (/og.png and the home page's card): the image uploaded in Admin →
 * Settings → Search and sharing (1200×630 from Cloudinary), else the generated card with the
 * owner's title and label. A Cloudinary problem falls back to the generated card.
 */
export async function shareCardResponse(): Promise<Response> {
  const { seo, share } = await getSeoDefaults();
  if (seo.shareImage) {
    try {
      const res = await fetch(cldStatic(seo.shareImage.path, "c_fill,g_center,w_1200,h_630,f_png"), { signal: AbortSignal.timeout(8000) });
      const type = res.headers.get("content-type") ?? "";
      if (res.ok && type.startsWith("image/")) {
        return new Response(await res.arrayBuffer(), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600" } });
      }
    } catch {
      // fall through to the generated card
    }
  }
  return renderOg({ title: share.title, kicker: share.kicker });
}
