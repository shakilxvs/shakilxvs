import { CldImage } from "@/components/ui/cld-image";
import { pastel, type PastelIndex } from "@/components/ui/pastel";
import { PracticeGlyph } from "@/components/tech/glyphs";
import type { ImageRef } from "@/lib/db/schema/content";
import { getStrings } from "@/modules/site/site-queries";
import { fmt } from "@/modules/site/strings";
import s from "../shop.module.css";

/**
 * A product photo cropped to 4:5, or (no photo yet) a pastel tile with the product's name and a
 * small parcel or file drawing. The label is from Admin → Texts. The frame around it (the dotted
 * plate) belongs to the card or gallery that places it.
 */
export async function ProductMedia({
  image,
  name,
  sizes,
  priority,
  kind = "physical",
}: {
  image: ImageRef | undefined;
  name: string;
  sizes: string;
  priority?: boolean;
  kind?: "physical" | "digital";
}) {
  if (image) {
    return (
      <div className={s.media}>
        <CldImage path={image.path} alt={image.alt || name} width={image.width} height={image.height} crop="c_fill,ar_4:5,g_auto" sizes={sizes} priority={priority} />
      </div>
    );
  }
  // Same colour for a product everywhere (grid, Drop, product page): picked from its name.
  const n = ((hash(name) % 6) + 1) as PastelIndex;
  const t = await getStrings();
  return (
    <div className={`${s.media} ${s.tile} pastel`} style={pastel(n)} role="img" aria-label={fmt(t["shop.media.photo_to_come"], { name })}>
      <PracticeGlyph kind={kind === "digital" ? "websites" : "commerce"} size={64} className={s.tileGlyph} />
      <span aria-hidden="true">{name}</span>
    </div>
  );
}

function hash(text: string): number {
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}
