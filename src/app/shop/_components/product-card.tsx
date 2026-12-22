import { dropNumber, priceLabel, STOCK_LABEL } from "@/modules/shop/display";
import { formatMoney } from "@/modules/shop/money";
import type { ShopProduct } from "@/modules/shop/repo";
import s from "../shop.module.css";
import { ProductMedia } from "./product-media";
import { ShopLink } from "./shop-link";

/** One product in the grid: photo first, then name, price and a quiet stock line. */
export function ProductCard({ product: p, currency, index }: { product: ShopProduct; currency: string; index: number }) {
  const sale = p.compareAt && p.compareAt > p.price;
  return (
    <ShopLink href={`/shop/${p.slug}`} className={s.card}>
      <ProductMedia image={p.media[0]} name={p.name} sizes="(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 33vw" priority={index < 3} />
      <span className={s.cardBody}>
        <span className={s.cardTop}>
          <span className={s.cardName}>{p.name}</span>
          <span className={s.cardPrice}>
            {sale ? <del className={s.was}>{formatMoney(p.compareAt!, currency)}</del> : null}
            {priceLabel(p, currency)}
          </span>
        </span>
        <span className={s.cardMeta}>
          {p.drop ? <span>{dropNumber(p.drop.number)}</span> : null}
          <span className={p.state === "out" ? s.out : p.state === "low" ? s.low : undefined}>
            {p.type === "digital" ? "Digital download" : STOCK_LABEL[p.state]}
          </span>
          {p.sample ? <span className="tag">Sample</span> : null}
        </span>
      </span>
    </ShopLink>
  );
}
