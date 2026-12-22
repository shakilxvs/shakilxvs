import type { Metadata } from "next";
import { withEntitySeo } from "@/lib/seo/entity-seo";
import { notFound } from "next/navigation";
import { CldImage } from "@/components/ui/cld-image";
import { markdownToBlocks } from "@/lib/markdown";
import { cld } from "@/lib/cloudinary-loader";
import { PostBody } from "@/app/(site)/insights/_components/post-body";
import { closedMetadata, dropNumber, priceLabel, shopMetadata, typeLabel } from "@/modules/shop/display";
import { formatMoney } from "@/modules/shop/money";
import { getShopConfig, getShopProduct, getShopVisible, listShopProducts } from "@/modules/shop/queries";
import { getStrings } from "@/modules/site/site-queries";
import { fmt, pick } from "@/modules/site/strings";
import { BuyBox } from "../_components/buy-box";
import { BUY_BOX_KEYS } from "../_components/labels";
import { OpeningSoon } from "../_components/opening-soon";
import { ProductCard } from "../_components/product-card";
import { ProductMedia } from "../_components/product-media";
import { ShopLink } from "../_components/shop-link";
import s from "../shop.module.css";

/** Built on first visit, then cached (ISR) until an admin write revalidates the shop. */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/shop/[slug]">): Promise<Metadata> {
  const t = await getStrings();
  if (!(await getShopVisible())) return closedMetadata(t);
  const { slug } = await params;
  const p = await getShopProduct(slug);
  if (!p) return { title: t["shop.meta.not_found"], robots: { index: false } };
  const img = p.media[0];
  return shopMetadata(
    withEntitySeo(p.seo, {
      title: p.name,
      description: p.summary || fmt(t["shop.product.meta_description"], { name: p.name }),
      path: `/${p.slug}`,
      noindex: p.sample,
      image: img ? cld(img.path, "c_fill,w_1200,h_630,g_auto") : undefined,
    }),
  );
}

export default async function ProductPage({ params }: PageProps<"/shop/[slug]">) {
  if (!(await getShopVisible())) return <OpeningSoon />;
  const { slug } = await params;
  const [p, config, products, t] = await Promise.all([getShopProduct(slug), getShopConfig(), listShopProducts(), getStrings()]);
  if (!p) notFound();
  const sale = p.compareAt && p.compareAt > p.price;
  const blocks = markdownToBlocks(p.description);
  // Others from the same Drop first, then the rest, sold-out last; three at most.
  const related = products
    .filter((o) => o.id !== p.id)
    .map((o, i) => ({ o, rank: (o.drop?.slug && o.drop.slug === p.drop?.slug ? 0 : 2) + (o.state === "out" ? 4 : 0), i }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .slice(0, 3)
    .map((r) => r.o);
  const physical = p.type === "physical";

  return (
    <>
      <article className={`w ${s.product}`} aria-labelledby="product-h">
        <nav aria-label={t["shop.crumbs_aria"]} className={s.crumbs}>
          <ol>
            <li>
              <ShopLink href="/shop">{t["shop.crumbs.shop"]}</ShopLink>
            </li>
            {p.drop ? (
              <li>
                <ShopLink href={`/shop/drops/${p.drop.slug}`}>{dropNumber(p.drop.number, t)}</ShopLink>
              </li>
            ) : null}
            <li aria-current="page">{p.name}</li>
          </ol>
        </nav>
        <div className={s.productGrid}>
          <div className={s.gallery}>
            <ProductMedia image={p.media[0]} name={p.name} kind={p.type} sizes="(max-width: 640px) 86vw, (max-width: 699px) 100vw, 55vw" priority />
            {p.media.slice(1).map((m, i) => (
              <div key={m.path} className={s.media}>
                <CldImage
                  path={m.path}
                  alt={m.alt || fmt(t["shop.media.photo_n"], { name: p.name, n: i + 2 })}
                  width={m.width}
                  height={m.height}
                  crop="c_fill,ar_4:5,g_auto"
                  sizes="(max-width: 640px) 86vw, (max-width: 699px) 50vw, 28vw"
                />
              </div>
            ))}
          </div>
          <div className={s.info}>
            <div className={s.infoHead}>
              <p className={s.issueMeta}>
                {p.drop ? <span>{dropNumber(p.drop.number, t)}</span> : null}
                <span>{typeLabel(p.type, t)}</span>
              </p>
              <h1 id="product-h" className={s.productName}>
                {p.name}
              </h1>
              <p className={s.productPrice}>
                {sale ? (
                  <del className={s.was}>
                    <span className="sr-only">{t["shop.product.was"]} </span>
                    {formatMoney(p.compareAt!, config.currency)}
                  </del>
                ) : null}
                {sale ? <span className="sr-only">{t["shop.product.now"]} </span> : null}
                {priceLabel(p, config.currency, t)}
              </p>
              {p.summary ? <p className="lead">{p.summary}</p> : null}
            </div>
            <BuyBox variants={p.variants} digital={!physical} productName={p.name} labels={pick(t, [...BUY_BOX_KEYS])} />
            <section className={s.deliver} aria-labelledby="deliver-h">
              <h2 id="deliver-h" className={s.deliverTitle}>
                {t["shop.product.delivery"]}
              </h2>
              {physical && config.zones.length ? (
                <ul className={s.deliverList}>
                  {config.zones.map((z) => (
                    <li key={z.code}>
                      <strong>{z.name}</strong>
                      <b>{z.fee ? formatMoney(z.fee, config.currency) : t["shop.free"]}</b>
                      {z.eta ? <span>{z.eta}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className={s.terms}>{physical ? config.codNote || t["shop.product.terms_physical"] : t["shop.product.terms_digital"]}</p>
            </section>
          </div>
          {blocks.length ? (
            <section className={s.details} aria-labelledby="details-h">
              <h2 id="details-h" className={s.detailsTitle}>
                {t["shop.product.details"]}
              </h2>
              <div className={s.prose}>
                <PostBody blocks={blocks} />
              </div>
            </section>
          ) : null}
        </div>
      </article>
      {related.length ? (
        <section className={`w ${s.related}`} aria-labelledby="related-h">
          <h2 id="related-h" className={s.relatedTitle}>
            {t["shop.product.related"]}
          </h2>
          <ul className={s.grid}>
            {related.map((o, i) => (
              <li key={o.id}>
                <ProductCard product={o} currency={config.currency} index={i + 3} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
