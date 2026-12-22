import type { Metadata } from "next";
import { CLOSED_METADATA, dropDate, dropNumber, shopMetadata, TYPE_LABEL } from "@/modules/shop/display";
import { getShopConfig, getShopEnabled, listShopDrops, listShopProducts } from "@/modules/shop/queries";
import { OpeningSoon } from "./_components/opening-soon";
import { ProductCard } from "./_components/product-card";
import { ShopFilter, type ShopFilterGroup } from "./_components/shop-filter";
import { ShopLink } from "./_components/shop-link";
import s from "./shop.module.css";

export async function generateMetadata(): Promise<Metadata> {
  if (!(await getShopEnabled())) return CLOSED_METADATA;
  return shopMetadata({
    title: "Shop",
    description: "Goods by shakilxvs, released in small Drops. Tees, shoes and digital files. Cash on delivery in Bangladesh.",
    path: "/",
  });
}

export default async function ShopHome() {
  if (!(await getShopEnabled())) return <OpeningSoon />;
  const [products, drops, config] = await Promise.all([listShopProducts(), listShopDrops(), getShopConfig()]);
  const latest = drops.reduce<(typeof drops)[number] | null>((a, d) => (!a || d.number > a.number ? d : a), null);
  const types = (["physical", "digital"] as const).filter((t) => products.some((p) => p.type === t));
  const groups: ShopFilterGroup[] = [
    { param: "drop", label: "Filter by Drop", options: drops.map((d) => ({ value: d.slug, label: dropNumber(d.number) })) },
    { param: "type", label: "Filter by type", options: types.map((t) => ({ value: t, label: TYPE_LABEL[t] })) },
  ];

  return (
    <>
      <section className={`w ${s.intro}`} aria-labelledby="shop-h">
        <h1 id="shop-h" className={s.title}>
          Things we make, released in small Drops.
        </h1>
        <p className="lead">Designed in Dhaka. Pay cash when it arrives; digital files come by email.</p>
      </section>

      {latest ? (
        <section className={`w ${s.issue}`} aria-labelledby="drop-h">
          <p className={s.issueMeta}>
            <span>{dropNumber(latest.number)}</span>
            {latest.releasedOn ? <span>{dropDate(latest.releasedOn)}</span> : null}
            {latest.sample ? <span className="tag">Sample</span> : null}
          </p>
          <div className={s.issueBody}>
            <h2 id="drop-h" className="h3">
              {latest.name}
            </h2>
            {latest.story ? <p className={s.story}>{latest.story.split(/\n+/)[0]}</p> : null}
            <ShopLink href={`/shop/drops/${latest.slug}`} className={s.more}>
              Read the Drop
            </ShopLink>
          </div>
        </section>
      ) : null}

      <section className={`w ${s.gridSec}`} aria-labelledby="all-h">
        <div className={s.gridHead}>
          <h2 id="all-h" className={s.gridTitle}>
            Everything <span>{products.length}</span>
          </h2>
          <ShopFilter groups={groups} target="#shop-grid" empty="#shop-empty" />
        </div>
        {products.length ? (
          <>
            <ul id="shop-grid" className={s.grid}>
              {products.map((p, i) => (
                <li key={p.id} data-drop={p.drop?.slug ?? ""} data-type={p.type}>
                  <ProductCard product={p} currency={config.currency} index={i} />
                </li>
              ))}
            </ul>
            <p id="shop-empty" className={s.empty} hidden>
              Nothing matches that. Try another Drop or type.
            </p>
          </>
        ) : (
          <p className={s.empty}>The first Drop is on its way.</p>
        )}
      </section>
    </>
  );
}
