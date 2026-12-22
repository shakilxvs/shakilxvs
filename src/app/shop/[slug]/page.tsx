import type { Metadata } from "next";
import { withEntitySeo } from "@/lib/seo/entity-seo";
import { notFound } from "next/navigation";
import { CldImage } from "@/components/ui/cld-image";
import { markdownToBlocks } from "@/lib/markdown";
import { cld } from "@/lib/cloudinary-loader";
import { PostBody } from "@/app/(site)/insights/_components/post-body";
import { CLOSED_METADATA, dropNumber, priceLabel, shopMetadata } from "@/modules/shop/display";
import { formatMoney } from "@/modules/shop/money";
import { getShopConfig, getShopEnabled, getShopProduct } from "@/modules/shop/queries";
import { BuyBox } from "../_components/buy-box";
import { OpeningSoon } from "../_components/opening-soon";
import { ProductMedia } from "../_components/product-media";
import { ShopLink } from "../_components/shop-link";
import s from "../shop.module.css";

/** Built on first visit, then cached (ISR) until an admin write revalidates the shop. */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/shop/[slug]">): Promise<Metadata> {
  if (!(await getShopEnabled())) return CLOSED_METADATA;
  const { slug } = await params;
  const p = await getShopProduct(slug);
  if (!p) return { title: "Not found", robots: { index: false } };
  const img = p.media[0];
  return shopMetadata(
    withEntitySeo(p.seo, {
      title: p.name,
      description: p.summary || `${p.name} by shakilxvs.`,
      path: `/${p.slug}`,
      noindex: p.sample,
      image: img ? cld(img.path, "c_fill,w_1200,h_630,g_auto") : undefined,
    }),
  );
}

export default async function ProductPage({ params }: PageProps<"/shop/[slug]">) {
  if (!(await getShopEnabled())) return <OpeningSoon />;
  const { slug } = await params;
  const [p, config] = await Promise.all([getShopProduct(slug), getShopConfig()]);
  if (!p) notFound();
  const sale = p.compareAt && p.compareAt > p.price;
  const blocks = markdownToBlocks(p.description);

  return (
    <article className={`w ${s.product}`}>
      <nav aria-label="Breadcrumb" className={s.crumbs}>
        <ShopLink href="/shop">Shop</ShopLink>
        {p.drop ? (
          <>
            <span aria-hidden="true">/</span>
            <ShopLink href={`/shop/drops/${p.drop.slug}`}>{dropNumber(p.drop.number)}</ShopLink>
          </>
        ) : null}
      </nav>
      <div className={s.productGrid}>
        <div className={s.gallery}>
          <ProductMedia image={p.media[0]} name={p.name} sizes="(max-width: 900px) 100vw, 55vw" priority />
          {p.media.slice(1).map((m, i) => (
            <div key={m.path} className={s.media}>
              <CldImage
                path={m.path}
                alt={m.alt || `${p.name}, photo ${i + 2}`}
                width={m.width}
                height={m.height}
                crop="c_fill,ar_4:5,g_auto"
                sizes="(max-width: 900px) 100vw, 55vw"
              />
            </div>
          ))}
        </div>
        <div className={s.info}>
          <div className={s.infoHead}>
            {p.sample ? <span className="tag">Sample</span> : null}
            <h1 className={s.productName}>{p.name}</h1>
            <p className={s.productPrice}>
              {sale ? (
                <del className={s.was}>
                  <span className="sr-only">Was </span>
                  {formatMoney(p.compareAt!, config.currency)}
                </del>
              ) : null}
              {sale ? <span className="sr-only">Now </span> : null}
              {priceLabel(p, config.currency)}
            </p>
            {p.summary ? <p className="lead">{p.summary}</p> : null}
          </div>
          <BuyBox variants={p.variants} digital={p.type === "digital"} productName={p.name} />
          {blocks.length ? (
            <div className={s.prose}>
              <PostBody blocks={blocks} />
            </div>
          ) : null}
          <p className={s.terms}>
            {p.type === "digital"
              ? "Free files arrive by email right away. Paid files arrive once payment is confirmed."
              : "Cash on delivery. We call or message to confirm before we ship."}
          </p>
        </div>
      </div>
    </article>
  );
}
