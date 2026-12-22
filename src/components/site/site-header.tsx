import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { getSiteGlobals, getStrings } from "@/modules/site/site-queries";
import { DesktopNav, MobileMenu } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

/** Header menu and button come from Admin → Site (defaults: today's menu). */
export async function SiteHeader() {
  const [{ nav }, s] = await Promise.all([getSiteGlobals(), getStrings()]);
  const items = nav.items.map((i) => ({ label: i.label, href: i.href, children: i.children }));
  return (
    <header className="relative z-20 bg-bg">
      <div className="mx-auto flex max-w-[1280px] items-center gap-5 px-10 py-4 max-[560px]:gap-2.5 max-[560px]:px-4 max-[560px]:py-3">
        <Link
          href="/"
          aria-label={s["nav.home_aria"]}
          className="flex min-h-11 flex-none items-center text-ink! no-underline"
        >
          <Logo />
        </Link>
        <DesktopNav items={items} label={s["nav.main_aria"]} />
        <div className="ml-auto flex flex-none items-center gap-2.5 min-[1181px]:ml-0">
          <ThemeToggle
            labels={{
              group: s["theme_toggle.group"],
              system: s["theme_toggle.system"],
              light: s["theme_toggle.light"],
              dark: s["theme_toggle.dark"],
            }}
          />
          {nav.cta.href ? (
            <Link
              href={nav.cta.href}
              className="btn bp hidden min-h-12 px-[22px] text-[15px] font-bold min-[1181px]:inline-flex"
            >
              {nav.cta.label}
            </Link>
          ) : null}
          <MobileMenu
            items={items}
            cta={nav.cta.href ? nav.cta : null}
            labels={{ nav: s["nav.main_aria"], open: s["nav.menu_open"], close: s["nav.menu_close"] }}
          />
        </div>
      </div>
    </header>
  );
}
