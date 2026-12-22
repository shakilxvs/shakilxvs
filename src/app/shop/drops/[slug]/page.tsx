import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CLOSED_METADATA, dropDate, dropNumber, shopMetadata } from "@/modules/shop/display";
import { getShopConfig, getShopDrop, getShopEnabled, listShopProducts } from "@/modules/shop/queries";
import { OpeningSoon } from "../../_components/opening-soon";
import { ProductCard } from "../../_components/product-card";
import { ShopLink } from "../../_components/shop-link";
import s from "../../shop.module.css";

/** Built on first visit, then cached (ISR) until an admin write revalidates the shop. */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/shop/drops/[slug]">): Promise<Metadata> {
  if (!(await getShopEnabled())) return CLOSED_METADATA;
  const { slug } = await params;
  const d = await getShopDrop(slug);
  if (!d) return { title: "Not found", robots: { index: false } };
  return shopMetadata({
    title: `${dropNumber(d.number)}: ${d.name}`,
    description: d.story.split(/\n+/)[0] || `${d.name}, a Drop from the shakilxvs shop.`,
    path: `/drops/${d.slug}`,
    noindex: d.sample,
  });
}

/** One Drop: its number, date and story, then what is in it. */
export default async function DropPage({ params }: PageProps<"/shop/drops/[slug]">) {
  if (!(await getShopEnabled())) return <OpeningSoon />;
  const { slug } = await params;
  const [drop, products, config] = await Promise.all([getShopDrop(slug), listShopProducts(), getShopConfig()]);
  if (!drop) notFound();
  const items = products.filter((p) => p.drop?.slug === drop.slug);

  return (
    <>
      <section className={`w ${s.dropHead}`} aria-labelledby="drop-h">
        <nav aria-label="Breadcrumb" className={s.crumbs}>
          <ShopLink href="/shop">Shop</ShopLink>
        </nav>
        <p className={s.issueMeta}>
          <span>{dropNumber(drop.number)}</span>
          {drop.releasedOn ? <span>{dropDate(drop.releasedOn)}</span> : null}
          <span>
            {items.length} {items.length === 1 ? "piece" : "pieces"}
          </span>
          {drop.sample ? <span className="tag">Sample</span> : null}
        </p>
        <h1 id="drop-h" className={s.title}>
          {drop.name}
        </h1>
        {drop.story
          ? drop.story
              .split(/\n+/)
              .filter((t) => t.trim())
              .map((t, i) => (
                <p key={i} className={s.story}>
                  {t}
                </p>
              ))
          : null}
      </section>
      <section className={`w ${s.gridSec}`} aria-label={`In ${drop.name}`}>
        {items.length ? (
          <ul className={s.grid}>
            {items.map((p, i) => (
              <li key={p.id}>
                <ProductCard product={p} currency={config.currency} index={i} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.empty}>Nothing in this Drop yet.</p>
        )}
      </section>
    </>
  );
}
