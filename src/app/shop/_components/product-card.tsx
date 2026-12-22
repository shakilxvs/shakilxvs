import { dropNumber, priceLabel, stockLabel } from "@/modules/shop/display";
import { formatMoney } from "@/modules/shop/money";
import type { ShopProduct } from "@/modules/shop/repo";
import { getStrings } from "@/modules/site/site-queries";
import s from "../shop.module.css";
import { ProductMedia } from "./product-media";
import { ShopLink } from "./shop-link";

/** One product in the grid: photo first, then name, price and a quiet stock line. Words from Admin → Texts. */
export async function ProductCard({ product: p, currency, index }: { product: ShopProduct; currency: string; index: number }) {
  const t = await getStrings();
  const sale = p.compareAt && p.compareAt > p.price;
  return (
    <ShopLink href={`/shop/${p.slug}`} className={s.card}>
      <ProductMedia image={p.media[0]} name={p.name} sizes="(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 33vw" priority={index < 3} />
      <span className={s.cardBody}>
        <span className={s.cardTop}>
          <span className={s.cardName}>{p.name}</span>
          <span className={s.cardPrice}>
            {sale ? <del className={s.was}>{formatMoney(p.compareAt!, currency)}</del> : null}
            {priceLabel(p, currency, t)}
          </span>
        </span>
        <span className={s.cardMeta}>
          {p.drop ? <span>{dropNumber(p.drop.number, t)}</span> : null}
          <span className={p.state === "out" ? s.out : p.state === "low" ? s.low : undefined}>
            {p.type === "digital" ? t["shop.card.digital"] : stockLabel(p.state, t)}
          </span>
          {p.sample ? <span className="tag">{t["shop.sample"]}</span> : null}
        </span>
      </span>
    </ShopLink>
  );
}
