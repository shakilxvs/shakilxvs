import { SiteTheme, SkipLink } from "@/components/site/site-chrome";
import { getShopConfig, getShopVisible, listShopDrops } from "@/modules/shop/queries";
import { getStrings } from "@/modules/site/site-queries";
import { ShopFooter, ShopHeader } from "./_components/shop-chrome";
import s from "./shop.module.css";

/**
 * The shop's own frame: the main site's floating glass header with the shop's items (name,
 * Drops, tracker, theme, cart) and a footer with help, Drops and delivery areas. No main-site
 * navigation, no banners. While the switch is off it shows the name only. Words come from
 * Admin → Texts.
 */
export default async function ShopLayout({ children }: LayoutProps<"/shop">) {
  const [open, t] = await Promise.all([getShopVisible(), getStrings()]);
  const [config, drops] = open ? await Promise.all([getShopConfig(), listShopDrops()]) : [null, []];
  return (
    <>
      <SiteTheme />
      <SkipLink />
      <ShopHeader open={open} drops={drops} t={t} />
      <main id="main" className={s.main}>
        {children}
      </main>
      <ShopFooter open={open} drops={drops} config={config} t={t} />
    </>
  );
}
