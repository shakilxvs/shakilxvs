"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["Activity", "/admin/email"],
  ["Templates", "/admin/email/templates"],
  ["Compose", "/admin/email/compose"],
  ["Signatures", "/admin/email/signatures"],
  ["Broadcasts", "/admin/email/broadcasts"],
  ["Suppressions", "/admin/email/suppressions"],
] as const;

export function EmailTabs() {
  const path = usePathname();
  return (
    <nav className="seg a-subnav e-tabs" aria-label="Email center">
      {TABS.map(([label, href]) => {
        const on = href === "/admin/email" ? path === href : path === href || path.startsWith(`${href}/`);
        return (
          <Link key={href} className="sg" href={href} aria-current={on ? "page" : undefined} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
