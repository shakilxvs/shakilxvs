import { ProductCard } from "@/app/shop/_components/product-card";
import { ShopFilter, type ShopFilterGroup } from "@/app/shop/_components/shop-filter";
import { ShopLink } from "@/app/shop/_components/shop-link";
import s from "@/app/shop/shop.module.css";
import { dropDate, dropNumber, typeLabel } from "@/modules/shop/display";
import { getShopConfig, listShopDrops, listShopProducts } from "@/modules/shop/queries";
import { getStrings } from "@/modules/site/site-queries";
import type { ShopGridProps, ShopIntroProps, ShopLatestProps } from "./shop.defs";
import type { SectionComponent } from "./types";

const Intro: SectionComponent<ShopIntroProps> = ({ props: p, ctx }) => (
  <section className={`w ${s.intro}`} aria-labelledby={ctx.id("shop-h")}>
    <h1 id={ctx.id("shop-h")} className={s.title}>
      {p.title}
    </h1>
    {p.lead ? <p className="lead">{p.lead}</p> : null}
  </section>
);

const Latest: SectionComponent<ShopLatestProps> = async ({ props: p, ctx }) => {
  const [drops, t] = await Promise.all([listShopDrops(), getStrings()]);
  const latest = drops.reduce<(typeof drops)[number] | null>((a, d) => (!a || d.number > a.number ? d : a), null);
  if (!latest) return null;
  return (
    <section className={`w ${s.issue}`} aria-labelledby={ctx.id("drop-h")}>
      <p className={s.issueMeta}>
        <span>{dropNumber(latest.number, t)}</span>
        {latest.releasedOn ? <span>{dropDate(latest.releasedOn)}</span> : null}
        {latest.sample ? <span className="tag">{p.sampleLabel}</span> : null}
      </p>
      <div className={s.issueBody}>
        <h2 id={ctx.id("drop-h")} className="h3">
          {latest.name}
        </h2>
        {latest.story ? <p className={s.story}>{latest.story.split(/\n+/)[0]}</p> : null}
        <ShopLink href={`/shop/drops/${latest.slug}`} className={s.more}>
          {p.readLabel}
        </ShopLink>
      </div>
    </section>
  );
};

const Grid: SectionComponent<ShopGridProps> = async ({ props: p, ctx }) => {
  const [products, drops, config, t] = await Promise.all([listShopProducts(), listShopDrops(), getShopConfig(), getStrings()]);
  const types = (["physical", "digital"] as const).filter((t) => products.some((pr) => pr.type === t));
  const groups: ShopFilterGroup[] = [
    { param: "drop", label: p.dropFilterLabel, options: drops.map((d) => ({ value: d.slug, label: dropNumber(d.number, t) })) },
    { param: "type", label: p.typeFilterLabel, options: types.map((ty) => ({ value: ty, label: typeLabel(ty, t) })) },
  ];
  const gridId = ctx.id("shop-grid");
  const emptyId = ctx.id("shop-empty");
  return (
    <section className={`w ${s.gridSec}`} aria-labelledby={ctx.id("all-h")}>
      <div className={s.gridHead}>
        <h2 id={ctx.id("all-h")} className={s.gridTitle}>
          {p.title} <span>{products.length}</span>
        </h2>
        <ShopFilter groups={groups} target={`#${gridId}`} empty={`#${emptyId}`} allLabel={t["shop.filter.all"]} />
      </div>
      {products.length ? (
        <>
          <ul id={gridId} className={s.grid}>
            {products.map((pr, i) => (
              <li key={pr.id} data-drop={pr.drop?.slug ?? ""} data-type={pr.type}>
                <ProductCard product={pr} currency={config.currency} index={i} />
              </li>
            ))}
          </ul>
          <p id={emptyId} className={s.empty} hidden>
            {p.emptyFiltered}
          </p>
        </>
      ) : (
        <p className={s.empty}>{p.emptyNone}</p>
      )}
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = {
  "shop.intro": Intro,
  "shop.latest": Latest,
  "shop.grid": Grid,
};
