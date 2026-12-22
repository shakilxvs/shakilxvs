import { Logo } from "@/components/brand/logo";
import { SiteTheme, SkipLink } from "@/components/site/site-chrome";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { siteUrl } from "@/lib/site-url";
import { getShopConfig, getShopEnabled } from "@/modules/shop/queries";
import { getStrings } from "@/modules/site/site-queries";
import { pick } from "@/modules/site/strings";
import { CartCount } from "./_components/cart-count";
import { CART_COUNT_KEYS } from "./_components/labels";
import { ShopLink } from "./_components/shop-link";
import s from "./shop.module.css";

/**
 * The shop's own frame: a quiet masthead (name, Drops, track, cart) and a short footer.
 * No main-site navigation, no banners. While the switch is off it shows the name only.
 * Words come from Admin → Texts (defaults: today's copy).
 */
export default async function ShopLayout({ children }: LayoutProps<"/shop">) {
  const [open, t] = await Promise.all([getShopEnabled(), getStrings()]);
  const config = open ? await getShopConfig() : null;
  const themeLabels = {
    group: t["theme_toggle.group"],
    system: t["theme_toggle.system"],
    light: t["theme_toggle.light"],
    dark: t["theme_toggle.dark"],
  };
  return (
    <>
      <SiteTheme />
      <SkipLink />
      <header className={s.mast}>
        <div className={`w ${s.mastIn}`}>
          {open ? (
            <ShopLink href="/shop" className={s.brand}>
              {/* One spoken name that starts with the visible words (WCAG 2.5.3). */}
              <span className="sr-only">{t["shop.mast.home_aria"]}</span>
              <span aria-hidden="true" style={{ display: "contents" }}>
                <Logo size="sm" />
                <span className={s.brandShop}>shop</span>
              </span>
            </ShopLink>
          ) : (
            <a href={siteUrl()} className={s.brand}>
              <span className="sr-only">{t["shop.mast.home_aria_closed"]}</span>
              <span aria-hidden="true" style={{ display: "contents" }}>
                <Logo size="sm" />
              </span>
            </a>
          )}
          <nav aria-label={t["shop.mast.nav_aria"]} className={s.mastNav}>
            {open ? (
              <>
                <ShopLink href="/shop/orders" className={s.mastLink}>
                  {t["shop.mast.track"]}
                </ShopLink>
                <CartCount labels={pick(t, [...CART_COUNT_KEYS])} />
              </>
            ) : null}
            <span className={s.mastTheme}>
              <ThemeToggle labels={themeLabels} />
            </span>
          </nav>
        </div>
      </header>
      <main id="main" className={s.main}>
        {children}
      </main>
      <footer className={s.foot}>
        <div className={`w ${s.footIn}`}>
          {open ? <p>{config?.codNote || t["shop.foot.cod_note"]}</p> : <p>{t["shop.foot.closed"]}</p>}
          <p>
            <a href={siteUrl()}>{t["shop.foot.site_link"]}</a>
            {open ? (
              <>
                {" · "}
                <a href={`${siteUrl()}/privacy`}>{t["shop.foot.privacy"]}</a>
                {" · "}
                <a href={`${siteUrl()}/terms`}>{t["shop.foot.terms"]}</a>
              </>
            ) : null}
          </p>
          {/* Phones: the masthead has room for the name and the cart only. */}
          <span className={s.footTheme}>
            <ThemeToggle labels={themeLabels} />
          </span>
        </div>
      </footer>
    </>
  );
}
