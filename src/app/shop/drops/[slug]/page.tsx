import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { closedMetadata, dropDate, dropNumber, shopMetadata } from "@/modules/shop/display";
import { getShopConfig, getShopDrop, getShopVisible, listShopProducts } from "@/modules/shop/queries";
import { getStrings } from "@/modules/site/site-queries";
import { fmt } from "@/modules/site/strings";
import { DropCover } from "../../_components/drop-cover";
import { OpeningSoon } from "../../_components/opening-soon";
import { ProductCard } from "../../_components/product-card";
import { ShopLink } from "../../_components/shop-link";
import s from "../../shop.module.css";

/** Built on first visit, then cached (ISR) until an admin write revalidates the shop. */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/shop/drops/[slug]">): Promise<Metadata> {
  const t = await getStrings();
  if (!(await getShopVisible())) return closedMetadata(t);
  const { slug } = await params;
  const d = await getShopDrop(slug);
  if (!d) return { title: t["shop.meta.not_found"], robots: { index: false } };
  return shopMetadata({
    title: `${dropNumber(d.number, t)}: ${d.name}`,
    description: d.story.split(/\n+/)[0] || fmt(t["shop.drop.meta_description"], { name: d.name }),
    path: `/drops/${d.slug}`,
    noindex: d.sample,
  });
}

/** One Drop: its cover (the number on a plate), date, size and story, then what is in it. */
export default async function DropPage({ params }: PageProps<"/shop/drops/[slug]">) {
  if (!(await getShopVisible())) return <OpeningSoon />;
  const { slug } = await params;
  const [drop, products, config, t] = await Promise.all([getShopDrop(slug), listShopProducts(), getShopConfig(), getStrings()]);
  if (!drop) notFound();
  const items = products.filter((p) => p.drop?.slug === drop.slug);
  const story = drop.story.split(/\n+/).filter((l) => l.trim());

  return (
    <>
      <section className={`w ${s.dropHead}`} aria-labelledby="drop-h">
        <div className={s.dropCopy}>
          <nav aria-label={t["shop.crumbs_aria"]} className={s.crumbs}>
            <ol>
              <li>
                <ShopLink href="/shop">{t["shop.crumbs.shop"]}</ShopLink>
              </li>
              <li aria-current="page">{dropNumber(drop.number, t)}</li>
            </ol>
          </nav>
          <p className={s.issueMeta}>
            <span>{dropNumber(drop.number, t)}</span>
            {drop.releasedOn ? <span>{dropDate(drop.releasedOn)}</span> : null}
            <span>{fmt(t[items.length === 1 ? "shop.drop.pieces_one" : "shop.drop.pieces_many"], { count: items.length })}</span>
          </p>
          <h1 id="drop-h" className={s.title}>
            {drop.name}
          </h1>
          {story.map((line, i) => (
            <p key={i} className={s.story}>
              {line}
            </p>
          ))}
        </div>
        <DropCover number={drop.number} />
      </section>
      <section className={`w ${s.gridSec}`} aria-label={fmt(t["shop.drop.grid_aria"], { name: drop.name })}>
        {items.length ? (
          <ul className={s.grid}>
            {items.map((p, i) => (
              <li key={p.id}>
                <ProductCard product={p} currency={config.currency} index={i} />
              </li>
            ))}
          </ul>
        ) : (
          <div className={s.empty}>
            <p>{t["shop.drop.empty"]}</p>
            <ShopLink href="/shop" className="btn bs">
              {t["shop.cart.back"]}
            </ShopLink>
          </div>
        )}
      </section>
    </>
  );
}
