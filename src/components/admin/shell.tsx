import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { SignOutButton } from "@/components/app/sign-out-button";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { CommandSearch } from "./command-search";
import { AdminIcon } from "./icon";
import { Crumbs, SideNav } from "./side-nav";

function initials(email: string) {
  const name = email.split("@")[0].replace(/[^a-z]/gi, " ").trim();
  const parts = name.split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase() || "A";
}

/** Owner console chrome: sidebar (nav, appearance, account) and a top bar with search. */
export function AdminShell({
  email,
  counts,
  children,
}: {
  email: string;
  counts: Record<string, number>;
  children: React.ReactNode;
}) {
  return (
    <div className="a-shell">
      <nav className="a-side" aria-label="Owner console">
        <div className="a-brand">
          <Link href="/admin" aria-label="shakilxvs, owner console home">
            <Logo size="sm" />
          </Link>
        </div>
        <SideNav counts={counts} />
        <div className="a-foot">
          <ThemeToggle />
          <div className="a-who">
            <span className="a-av" aria-hidden="true">
              {initials(email)}
            </span>
            <span className="a-who-t">
              <strong title={email}>{email}</strong>
              <span>Admin, 2FA on</span>
            </span>
          </div>
          <SignOutButton />
        </div>
      </nav>
      <div style={{ minWidth: 0 }}>
        <header className="a-top">
          <Crumbs />
          <CommandSearch />
          <Link className="a-ib" href="/" aria-label="View the public site" title="View the public site" target="_blank">
            <AdminIcon d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
          </Link>
        </header>
        <main id="main" className="a-main">
          {children}
        </main>
      </div>
    </div>
  );
}
