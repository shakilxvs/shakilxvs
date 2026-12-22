import { Logo } from "@/components/brand/logo";
import { HeaderShell } from "@/components/site/header-shell";
import h from "@/components/site/header.module.css";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { siteUrl } from "@/lib/site-url";
import { getSiteSettings } from "@/modules/settings/queries";
import { formatMoney } from "@/modules/shop/money";
import type { ShopConfig, ShopDrop } from "@/modules/shop/repo";
import { getSiteGlobals } from "@/modules/site/site-queries";
import { copyrightLine } from "@/modules/site/globals";
import { pick, type Strings } from "@/modules/site/strings";
import { CartCount } from "./cart-count";
import c from "./chrome.module.css";
import { CART_COUNT_KEYS } from "./labels";
import { ShopLink } from "./shop-link";
import { ShopMenu, ShopNav, type ShopNavItem } from "./shop-nav";

/** Newest Drops first, at most three in the bar (all of them in the footer). */
function dropLinks(drops: ShopDrop[], max = Infinity): ShopNavItem[] {
  return [...drops]
    .sort((a, b) => b.number - a.number)
    .slice(0, max)
    .map((d) => ({ label: d.name, href: `/shop/drops/${d.slug}` }));
}

const themeLabels = (t: Strings) => ({
  group: t["theme_toggle.group"],
  system: t["theme_toggle.system"],
  light: t["theme_toggle.light"],
  dark: t["theme_toggle.dark"],
});

/**
 * The shop's floating header: the main site's glass bar (HeaderShell + header.module.css) with the
 * shop's own items: the name, the Drops, the tracker, the theme switch and the cart. While the
 * shop is closed it shows the name (linking to the main site) and the theme switch only.
 */
export function ShopHeader({ open, drops, t }: { open: boolean; drops: ShopDrop[]; t: Strings }) {
  const items = open ? [...dropLinks(drops, 3), { label: t["shop.mast.track"], href: "/shop/orders" }] : [];
  const mark = (
    <span aria-hidden="true" className={`inline-flex items-center ${c.brand}`}>
      <Logo size="sm" />
      {open ? <span className={c.shop}>{t["shop.mast.wordmark"]}</span> : null}
    </span>
  );
  return (
    <HeaderShell>
      <div className={h.wrap}>
        <div className={h.bar}>
          {open ? (
            <ShopLink href="/shop" className={h.home}>
              {/* One spoken name that starts with the visible words (WCAG 2.5.3). */}
              <span className="sr-only">{t["shop.mast.home_aria"]}</span>
              {mark}
            </ShopLink>
          ) : (
            <a href={siteUrl()} className={h.home}>
              <span className="sr-only">{t["shop.mast.home_aria_closed"]}</span>
              {mark}
            </a>
          )}
          {open ? <ShopNav items={items} label={t["shop.mast.nav_aria"]} /> : null}
          <div className={h.actions}>
            {open ? (
              <>
                <span className={c.theme}>
                  <ThemeToggle labels={themeLabels(t)} />
                </span>
                <CartCount labels={pick(t, [...CART_COUNT_KEYS])} />
                <ShopMenu
                  items={items}
                  label={t["shop.mast.nav_aria"]}
                  labels={{ open: t["nav.menu_open"], close: t["nav.menu_close"] }}
                  theme={{ title: t["theme_toggle.group"], labels: themeLabels(t) }}
                  site={{ label: t["shop.foot.site_link"], href: siteUrl() }}
                />
              </>
            ) : (
              <ThemeToggle labels={themeLabels(t)} />
            )}
          </div>
        </div>
      </div>
    </HeaderShell>
  );
}

/**
 * The shop's footer, in the site's deep band: how payment works (Shop settings → cash-on-delivery
 * note), help (tracker and Settings → Contact email), the Drops, the delivery areas with their
 * fees, then the way back to the studio and the legal pages. Closed: the last row only.
 */
export async function ShopFooter({ open, drops, config, t }: { open: boolean; drops: ShopDrop[]; config: ShopConfig | null; t: Strings }) {
  const [{ footer }, settings] = await Promise.all([getSiteGlobals(), getSiteSettings()]);
  const email = settings.contactEmail;
  const zones = config?.zones ?? [];
  return (
    <footer className={`dk ${c.foot}`}>
      <div className={`w ${c.footIn} ${open ? "" : c.closed}`}>
        {open ? (
          <div className={c.footTop}>
            <div className={c.footBrand}>
              <ShopLink href="/shop" className={c.footHome}>
                <span className="sr-only">{t["shop.mast.home_aria"]}</span>
                <span aria-hidden="true" className="inline-flex items-center gap-2.5">
                  <Logo size="sm" />
                  <span className={c.shop}>{t["shop.mast.wordmark"]}</span>
                </span>
              </ShopLink>
              <p className={c.footNote}>{config?.codNote || t["shop.foot.cod_note"]}</p>
            </div>
            <div className={c.cols}>
              <div>
                <p className={c.colTitle}>{t["shop.foot.help"]}</p>
                <ul className={c.list}>
                  <li>
                    <ShopLink href="/shop/orders">{t["shop.mast.track"]}</ShopLink>
                  </li>
                </ul>
                {email ? (
                  <p className={c.ask}>
                    {t["shop.foot.contact"]}{" "}
                    <a href={`mailto:${email}`} className={c.mail}>
                      {email}
                    </a>
                  </p>
                ) : null}
              </div>
              {drops.length ? (
                <div>
                  <p className={c.colTitle}>{t["shop.foot.drops"]}</p>
                  <ul className={c.list}>
                    {dropLinks(drops).map((d) => (
                      <li key={d.href}>
                        <ShopLink href={d.href}>{d.label}</ShopLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {zones.length && config ? (
                <div>
                  <p className={c.colTitle}>{t["shop.foot.delivery"]}</p>
                  <ul className={c.zones}>
                    {zones.map((z) => (
                      <li key={z.code}>
                        {z.name}
                        <span>{[z.fee ? formatMoney(z.fee, config.currency) : t["shop.free"], z.eta].filter(Boolean).join(" · ")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        <div className={c.base}>
          <span>{copyrightLine(footer.copyright)}</span>
          <span className={c.legal}>
            <a href={siteUrl()}>{t["shop.foot.site_link"]}</a>
            {open ? (
              <>
                <a href={`${siteUrl()}/privacy`}>{t["shop.foot.privacy"]}</a>
                <a href={`${siteUrl()}/terms`}>{t["shop.foot.terms"]}</a>
              </>
            ) : null}
          </span>
        </div>
      </div>
    </footer>
  );
}
