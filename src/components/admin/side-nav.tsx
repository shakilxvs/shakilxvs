"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminIcon } from "./icon";
import { ADMIN_NAV, navItemFor } from "./nav";

/** Sidebar links; the current area gets aria-current. Counts come from the server layout. */
export function SideNav({ counts }: { counts: Record<string, number> }) {
  const pathname = usePathname();
  const current = navItemFor(pathname)?.href;
  return (
    <ul className="a-nav">
      {ADMIN_NAV.map((n, i) => {
        const heading = n.group && n.group !== ADMIN_NAV[i - 1]?.group ? n.group : null;
        const count = counts[n.href];
        return (
          <li key={n.href}>
            {heading ? <p className="a-group">{heading}</p> : null}
            <Link className="a-ni" href={n.href} aria-current={current === n.href ? "page" : undefined}>
              <AdminIcon d={n.icon} />
              {n.label}
              {count ? (
                <span className="a-cnt" aria-label={`${count} new`}>
                  {count}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** "Owner console > Area > Page" from the path. Page titles come from the page via `title`. */
export function Crumbs() {
  const pathname = usePathname();
  const item = navItemFor(pathname);
  const rest = item && pathname !== item.href ? pathname.slice(item.href.length + 1).split("/")[0] : "";
  const leaf = (rest && item?.sections?.[rest]) || (rest === "new" ? "New" : rest ? "Edit" : null);
  return (
    <nav aria-label="Breadcrumb" className="a-crumb">
      <Link href="/admin" className="a-hm">
        Owner console
      </Link>
      {item && item.href !== "/admin" ? (
        <>
          <span aria-hidden="true">/</span>
          {leaf ? <Link href={item.href}>{item.label}</Link> : <strong aria-current="page">{item.label}</strong>}
        </>
      ) : null}
      {leaf ? (
        <>
          <span aria-hidden="true">/</span>
          <strong aria-current="page">{leaf}</strong>
        </>
      ) : null}
      {!item || item.href === "/admin" ? (
        <>
          <span aria-hidden="true">/</span>
          <strong aria-current="page">Overview</strong>
        </>
      ) : null}
    </nav>
  );
}
