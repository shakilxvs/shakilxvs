import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { getSiteSettings } from "@/modules/settings/queries";
import { getSiteGlobals, getStrings } from "@/modules/site/site-queries";
import { HeaderShell } from "./header-shell";
import s from "./header.module.css";
import { DesktopNav, MobileMenu } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

/** Floating header. Menu and button come from Admin → Site; the menu's email is Settings → Contact email. */
export async function SiteHeader() {
  const [{ nav }, t, settings] = await Promise.all([getSiteGlobals(), getStrings(), getSiteSettings()]);
  const items = nav.items.map((i) => ({ label: i.label, href: i.href, children: i.children }));
  return (
    <HeaderShell>
      <div className={s.wrap}>
        <div className={s.bar}>
          <Link href="/" aria-label={t["nav.home_aria"]} className={s.home}>
            <Logo />
          </Link>
          <DesktopNav items={items} label={t["nav.main_aria"]} />
          <div className={s.actions}>
            <ThemeToggle
              labels={{
                group: t["theme_toggle.group"],
                system: t["theme_toggle.system"],
                light: t["theme_toggle.light"],
                dark: t["theme_toggle.dark"],
              }}
            />
            {nav.cta.href ? (
              <Link href={nav.cta.href} className={`btn bp ${s.cta}`}>
                {nav.cta.label}
              </Link>
            ) : null}
            <MobileMenu
              items={items}
              cta={nav.cta.href ? nav.cta : null}
              email={settings.contactEmail}
              labels={{ nav: t["nav.main_aria"], open: t["nav.menu_open"], close: t["nav.menu_close"] }}
            />
          </div>
        </div>
      </div>
    </HeaderShell>
  );
}
