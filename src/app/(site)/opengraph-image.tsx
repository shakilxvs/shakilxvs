import { OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og";
import { DEFAULT_OG } from "@/lib/seo/metadata";
import { shareCardResponse } from "@/lib/seo/share-card";

export const alt = DEFAULT_OG.alt;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

/** The home page's card: the same site-wide card as /og.png (editable in Admin → Settings). */
export default function Image() {
  return shareCardResponse();
}
