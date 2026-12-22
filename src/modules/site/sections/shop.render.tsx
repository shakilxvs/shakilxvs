import { DropCover } from "@/app/shop/_components/drop-cover";
import { ProductCard } from "@/app/shop/_components/product-card";
import { FilterReset, ShopFilter, type ShopFilterGroup } from "@/app/shop/_components/shop-filter";
import { ShopStackDrawing } from "@/app/shop/_components/shop-drawings";
import { ShopLink } from "@/app/shop/_components/shop-link";
import s from "@/app/shop/shop.module.css";
import { siteUrl } from "@/lib/site-url";
import { dropDate, dropNumber, typeLabel } from "@/modules/shop/display";
import { getShopConfig, listShopDrops, listShopProducts } from "@/modules/shop/queries";
import { getStrings } from "@/modules/site/site-queries";
import { fmt } from "@/modules/site/strings";
import type { ShopGridProps, ShopIntroProps, ShopLatestProps } from "./shop.defs";
import type { SectionComponent } from "./types";

/** The grid's anchor, for the intro's button. */
const GRID_ANCHOR = "everything";

const Intro: SectionComponent<ShopIntroProps> = ({ props: p, ctx }) => (
  <section className={`w ${s.hero}`} aria-labelledby={ctx.id("shop-h")}>
    <div className={s.heroCopy}>
      <h1 id={ctx.id("shop-h")} className={`h1 ${s.heroTitle}`}>
        {p.title}
      </h1>
      {p.lead ? <p className="lead">{p.lead}</p> : null}
      {p.ctaLabel ? (
        <a href={`#${GRID_ANCHOR}`} className="btn bp">
          {p.ctaLabel}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 5v14M6 13l6 6 6-6" />
          </svg>
        </a>
      ) : null}
    </div>
    <div className={s.heroArt} aria-hidden="true">
      <ShopStackDrawing className={s.heroSvg} layer={s.heroLayer} />
    </div>
  </section>
);

/** The newest Drop as a cover: its number large on a plate, then name, date, size and story. */
const Latest: SectionComponent<ShopLatestProps> = async ({ props: p, ctx }) => {
  const [drops, products, t] = await Promise.all([listShopDrops(), listShopProducts(), getStrings()]);
  const latest = drops.reduce<(typeof drops)[number] | null>((a, d) => (!a || d.number > a.number ? d : a), null);
  if (!latest) return null;
  const pieces = products.filter((pr) => pr.drop?.slug === latest.slug).length;
  return (
    <section className={`w ${s.latestSec}`} aria-labelledby={ctx.id("drop-h")}>
      <div className={s.latest}>
        <DropCover number={latest.number} />
        <div className={s.latestBody}>
          <p className={s.issueMeta}>
            <span>{dropNumber(latest.number, t)}</span>
            {latest.releasedOn ? <span>{dropDate(latest.releasedOn)}</span> : null}
            <span>{fmt(t[pieces === 1 ? "shop.drop.pieces_one" : "shop.drop.pieces_many"], { count: pieces })}</span>
          </p>
          <h2 id={ctx.id("drop-h")} className={`h2 ${s.latestTitle}`}>
            {latest.name}
          </h2>
          {latest.story ? <p className={s.story}>{latest.story.split(/\n+/)[0]}</p> : null}
          {p.readLabel ? (
            <ShopLink href={`/shop/drops/${latest.slug}`} className="btn bs">
              {p.readLabel}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </ShopLink>
          ) : null}
        </div>
      </div>
    </section>
  );
};

const Grid: SectionComponent<ShopGridProps> = async ({ props: p, ctx }) => {
  const [products, drops, config, t] = await Promise.all([listShopProducts(), listShopDrops(), getShopConfig(), getStrings()]);
  const types = (["physical", "digital"] as const).filter((ty) => products.some((pr) => pr.type === ty));
  const groups: ShopFilterGroup[] = [
    { param: "drop", label: p.dropFilterLabel, options: drops.filter((d) => products.some((pr) => pr.drop?.slug === d.slug)).map((d) => ({ value: d.slug, label: dropNumber(d.number, t) })) },
    { param: "type", label: p.typeFilterLabel, options: types.map((ty) => ({ value: ty, label: typeLabel(ty, t) })) },
  ];
  const gridId = ctx.id("shop-grid");
  const emptyId = ctx.id("shop-empty");
  return (
    <section id={GRID_ANCHOR} className={`w ${s.gridSec}`} aria-labelledby={ctx.id("all-h")}>
      <div className={s.gridHead}>
        <h2 id={ctx.id("all-h")} className={s.gridTitle}>
          {p.title} <span>{products.length}</span>
        </h2>
        <ShopFilter
          groups={groups}
          items={products.map((pr) => ({ drop: pr.drop?.slug ?? "", type: pr.type }))}
          target={`#${gridId}`}
          empty={`#${emptyId}`}
          allLabel={t["shop.filter.all"]}
        />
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
          <div id={emptyId} className={s.empty} hidden>
            <p>{p.emptyFiltered}</p>
            {p.resetLabel ? <FilterReset params={groups.map((g) => g.param)} label={p.resetLabel} /> : null}
          </div>
        </>
      ) : (
        <div className={s.empty}>
          <p>{p.emptyNone}</p>
          <a href={siteUrl()} className="btn bs">
            {t["shop.soon.cta"]}
          </a>
        </div>
      )}
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = {
  "shop.intro": Intro,
  "shop.latest": Latest,
  "shop.grid": Grid,
};
