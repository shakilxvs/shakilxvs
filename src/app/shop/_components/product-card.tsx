import { dropNumber, priceLabel, stockLabel } from "@/modules/shop/display";
import { formatMoney } from "@/modules/shop/money";
import type { ShopProduct } from "@/modules/shop/repo";
import { getStrings } from "@/modules/site/site-queries";
import s from "../shop.module.css";
import { ProductMedia } from "./product-media";
import { ShopLink } from "./shop-link";

/**
 * One product in a grid: the photo on a dotted plate (it lifts off the plate on hover), then
 * name, price and one quiet line: its Drop, and stock only when it matters (few left, sold out)
 * or that it is a download. Words from Admin → Texts.
 */
export async function ProductCard({
  product: p,
  currency,
  index,
  sizes = "(max-width: 559px) 100vw, (max-width: 899px) 50vw, 420px",
}: {
  product: ShopProduct;
  currency: string;
  index: number;
  sizes?: string;
}) {
  const t = await getStrings();
  const sale = p.compareAt && p.compareAt > p.price;
  const note = p.type === "digital" ? t["shop.card.digital"] : p.state === "low" || p.state === "out" ? stockLabel(p.state, t) : "";
  return (
    <ShopLink href={`/shop/${p.slug}`} className={s.card} data-out={p.state === "out" || undefined}>
      <div className={s.frame}>
        <ProductMedia image={p.media[0]} name={p.name} kind={p.type} sizes={sizes} priority={index < 3} />
      </div>
      <span className={s.cardBody}>
        <span className={s.cardTop}>
          <span className={s.cardName}>{p.name}</span>
          <span className={s.cardPrice}>
            {sale ? (
              <del className={s.was}>
                <span className="sr-only">{t["shop.product.was"]} </span>
                {formatMoney(p.compareAt!, currency)}
              </del>
            ) : null}
            {sale ? <span className="sr-only">{t["shop.product.now"]} </span> : null}
            {priceLabel(p, currency, t)}
          </span>
        </span>
        {p.drop || note ? (
          <span className={s.cardMeta}>
            {p.drop ? <span>{dropNumber(p.drop.number, t)}</span> : null}
            {note ? <span className={p.state === "out" ? s.out : p.state === "low" ? s.low : undefined}>{note}</span> : null}
          </span>
        ) : null}
      </span>
    </ShopLink>
  );
}
