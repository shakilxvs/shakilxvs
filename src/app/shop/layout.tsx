import { Logo } from "@/components/brand/logo";
import { SiteTheme, SkipLink } from "@/components/site/site-chrome";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { siteUrl } from "@/lib/site-url";
import { getShopConfig, getShopEnabled } from "@/modules/shop/queries";
import { CartCount } from "./_components/cart-count";
import { ShopLink } from "./_components/shop-link";
import s from "./shop.module.css";

/**
 * The shop's own frame: a quiet masthead (name, Drops, track, cart) and a short footer.
 * No main-site navigation, no banners. While the switch is off it shows the name only.
 */
export default async function ShopLayout({ children }: LayoutProps<"/shop">) {
  const open = await getShopEnabled();
  const config = open ? await getShopConfig() : null;
  return (
    <>
      <SiteTheme />
      <SkipLink />
      <header className={s.mast}>
        <div className={`w ${s.mastIn}`}>
          {open ? (
            <ShopLink href="/shop" className={s.brand}>
              {/* One spoken name that starts with the visible words (WCAG 2.5.3). */}
              <span className="sr-only">shakilxvs shop, home</span>
              <span aria-hidden="true" style={{ display: "contents" }}>
                <Logo size="sm" />
                <span className={s.brandShop}>shop</span>
              </span>
            </ShopLink>
          ) : (
            <a href={siteUrl()} className={s.brand}>
              <span className="sr-only">shakilxvs, home</span>
              <span aria-hidden="true" style={{ display: "contents" }}>
                <Logo size="sm" />
              </span>
            </a>
          )}
          <nav aria-label="Shop" className={s.mastNav}>
            {open ? (
              <>
                <ShopLink href="/shop/orders" className={s.mastLink}>
                  Track an order
                </ShopLink>
                <CartCount />
              </>
            ) : null}
            <span className={s.mastTheme}>
              <ThemeToggle />
            </span>
          </nav>
        </div>
      </header>
      <main id="main" className={s.main}>
        {children}
      </main>
      <footer className={s.foot}>
        <div className={`w ${s.footIn}`}>
          {open ? <p>{config?.codNote || "Cash on delivery across Bangladesh. Digital goods arrive by email."}</p> : <p>shakilxvs</p>}
          <p>
            <a href={siteUrl()}>shakilxvs.com</a>
            {open ? (
              <>
                {" · "}
                <a href={`${siteUrl()}/privacy`}>Privacy</a>
                {" · "}
                <a href={`${siteUrl()}/terms`}>Terms</a>
              </>
            ) : null}
          </p>
          {/* Phones: the masthead has room for the name and the cart only. */}
          <span className={s.footTheme}>
            <ThemeToggle />
          </span>
        </div>
      </footer>
    </>
  );
}
