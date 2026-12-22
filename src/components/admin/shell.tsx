import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { AccountBlock } from "./account";
import { CommandSearch } from "./command-search";
import { AdminIcon } from "./icon";
import { MobileNav } from "./mobile-nav";
import { Crumbs, SideNav, SelectedTabsInView } from "./side-nav";

/** Brand, the scrolling nav list and the pinned account block. Used by the sidebar and the phone drawer. */
function SidebarBody({ email, counts }: { email: string; counts: Record<string, number> }) {
  return (
    <>
      <div className="a-brand">
        <Link href="/admin" aria-label="shakilxvs, owner console home">
          <Logo size="sm" />
        </Link>
      </div>
      <nav className="a-nav-scroll" aria-label="Owner console">
        <SideNav counts={counts} />
      </nav>
      <AccountBlock email={email} />
    </>
  );
}

/**
 * Owner console chrome. Desktop: a full-height sidebar where only the nav list scrolls and the account
 * stays pinned at the bottom. Under 900px: the same sidebar in a drawer behind a menu button. The top bar
 * holds the breadcrumb, appearance menu, search and a link to the public site.
 */
export function AdminShell({ email, counts, children }: { email: string; counts: Record<string, number>; children: React.ReactNode }) {
  return (
    <div className="a-shell">
      <aside className="a-side a-side-desk">
        <SidebarBody email={email} counts={counts} />
      </aside>
      <SelectedTabsInView />
      <div className="a-shell-col">
        <header className="a-top">
          <MobileNav>
            <SidebarBody email={email} counts={counts} />
          </MobileNav>
          <Crumbs />
          <div className="a-top-tools">
            <ThemeToggle className="a-theme" />
            <CommandSearch />
            <Link className="a-ib a-tip" href="/" aria-label="View the public site" data-tip="View the site" target="_blank" prefetch={false}>
              <AdminIcon d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </Link>
          </div>
        </header>
        <main id="main" className="a-main">
          {children}
        </main>
      </div>
    </div>
  );
}
