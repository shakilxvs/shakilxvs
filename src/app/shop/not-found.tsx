import { MissingPlateDrawing } from "@/components/tech/glyphs";
import { getStrings } from "@/modules/site/site-queries";
import { ShopLink } from "./_components/shop-link";
import s from "./shop.module.css";

/** A missing product or Drop, inside the shop's own header and footer: what happened, and the way back. Words from Admin → Texts. */
export default async function ShopNotFound() {
  const t = await getStrings();
  return (
    <section className={`w art ${s.soon}`} aria-labelledby="nf-h">
      <div className={s.soonCopy}>
        <h1 id="nf-h" className="h2">
          {t["shop.notfound.title"]}
        </h1>
        <p className="lead">{t["shop.notfound.lead"]}</p>
        <ShopLink href="/shop" className="btn bp">
          {t["shop.cart.back"]}
        </ShopLink>
      </div>
      <MissingPlateDrawing className="artd" />
    </section>
  );
}
