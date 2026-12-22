import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/lib/seo/og";
import { DEFAULT_OG } from "@/lib/seo/metadata";

export const alt = DEFAULT_OG.alt;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg({ title: DEFAULT_OG.title, kicker: DEFAULT_OG.kicker });
}
