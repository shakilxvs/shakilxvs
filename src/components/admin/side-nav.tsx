"use client";

import Link from "next/link";
import { Fragment, useEffect } from "react";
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

/** "Owner console / Area / Page" from the path. On phones only the last part shows. */
export function Crumbs() {
  const pathname = usePathname();
  const item = navItemFor(pathname);
  const rest = item && pathname !== item.href ? pathname.slice(item.href.length + 1).split("/")[0] : "";
  const leaf = (rest && item?.sections?.[rest]) || (rest === "new" ? "New" : rest ? "Edit" : null);
  const parts: { label: string; href?: string }[] = [{ label: "Owner console", href: "/admin" }];
  if (!item || item.href === "/admin") parts.push({ label: "Overview" });
  else if (leaf) parts.push({ label: item.label, href: item.href }, { label: leaf });
  else parts.push({ label: item.label });
  return (
    <nav aria-label="Breadcrumb" className="a-crumb">
      {parts.map((p, i) => {
        const last = i === parts.length - 1;
        return (
          <Fragment key={p.label + i}>
            {i ? (
              <span aria-hidden="true" className={last ? "a-crumb-sep" : "a-crumb-mid"}>
                /
              </span>
            ) : null}
            {last ? (
              <strong aria-current="page">{p.label}</strong>
            ) : (
              <Link href={p.href!} className={i === 0 ? "a-hm" : "a-crumb-mid"}>
                {p.label}
              </Link>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}

/**
 * Tab rows scroll sideways when they don't fit (phones, long stage lists). After each navigation,
 * scroll every row so its selected tab is in view; otherwise the current tab can sit off-screen.
 */
export function SelectedTabsInView() {
  const pathname = usePathname();
  useEffect(() => {
    for (const seg of document.querySelectorAll<HTMLElement>(".a-shell .seg")) {
      if (seg.scrollWidth <= seg.clientWidth) continue;
      const on = seg.querySelector<HTMLElement>('[aria-current="page"], [aria-selected="true"], [aria-pressed="true"]');
      if (on) seg.scrollLeft = on.offsetLeft - (seg.clientWidth - on.offsetWidth) / 2;
    }
  }, [pathname]);
  return null;
}
