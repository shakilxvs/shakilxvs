"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import h from "@/components/site/header.module.css";
import { ThemeToggle, type ThemeToggleLabels } from "@/components/site/theme-toggle";
import { stripShopPrefix } from "@/modules/shop/urls";
import c from "./chrome.module.css";
import { ShopLink } from "./shop-link";

export type ShopNavItem = { label: string; href: string };

/** True when `href` (written with the /shop prefix) is the page shown, on any host. */
function isHere(pathname: string, href: string) {
  const here = stripShopPrefix(pathname);
  const to = stripShopPrefix(href);
  return to !== "/" && (here === to || here.startsWith(`${to}/`));
}

/** The Drops and the tracker in the bar (1024px and up). */
export function ShopNav({ items, label }: { items: ShopNavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className={c.nav}>
      {items.map((i) => (
        <ShopLink key={i.href} href={i.href} className={c.link} aria-current={isHere(pathname, i.href) ? "page" : undefined}>
          {i.label}
        </ShopLink>
      ))}
    </nav>
  );
}

const arrow = (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/**
 * Under 1024px: the same links in the main site's full-screen sheet, under the bar (which keeps
 * the cart and the close button). The page behind goes inert; Escape, a link or a wide screen
 * closes it. Below 480px the theme switch lives here too.
 */
export function ShopMenu({
  items,
  label,
  labels,
  theme,
  site,
}: {
  items: ShopNavItem[];
  label: string;
  labels: { open: string; close: string };
  theme: { title: string; labels: ThemeToggleLabels };
  site: { label: string; href: string };
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  // Close when the route changes (state reset during render, no effect needed).
  if (open && openedAt !== pathname) {
    setOpen(false);
    setOpenedAt(pathname);
  }

  useEffect(() => {
    if (!open || !host) return;
    const root = document.documentElement;
    const others = host.parentElement
      ? (Array.from(host.parentElement.children).filter((el) => el !== host && !el.hasAttribute("inert")) as HTMLElement[])
      : [];
    others.forEach((el) => el.setAttribute("inert", ""));
    host.setAttribute("data-menu", "");
    root.setAttribute("data-menu", "");
    const frame = requestAnimationFrame(() => sheet.current?.querySelector<HTMLElement>("a")?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      setOpen(false);
      button.current?.focus();
    };
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      cancelAnimationFrame(frame);
      others.forEach((el) => el.removeAttribute("inert"));
      host.removeAttribute("data-menu");
      root.removeAttribute("data-menu");
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open, host]);

  const close = () => setOpen(false);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="shop-menu"
        aria-label={open ? labels.close : labels.open}
        onClick={() => {
          // Rendered into the <header>, outside the bar: the bar's backdrop-filter would make it
          // the containing block of a fixed child.
          setHost(button.current?.closest<HTMLElement>("[data-site-header]") ?? null);
          setOpenedAt(pathname);
          setOpen((o) => !o);
        }}
        className={c.menu}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8h16M4 16h16" />}
        </svg>
      </button>
      {open && host
        ? createPortal(
            <div ref={sheet} className={h.sheet}>
              <nav id="shop-menu" aria-label={label} className={h.sheetNav}>
                {items.map((i, n) => (
                  <ShopLink
                    key={i.href}
                    href={i.href}
                    aria-current={isHere(pathname, i.href) ? "page" : undefined}
                    className={h.big}
                    style={{ "--i": n } as React.CSSProperties}
                    onClick={close}
                  >
                    {i.label}
                    {arrow}
                  </ShopLink>
                ))}
              </nav>
              <div className={h.sheetFoot}>
                <div className={c.sheetTheme}>
                  <span>{theme.title}</span>
                  <ThemeToggle labels={theme.labels} />
                </div>
                <a href={site.href} className={h.mail}>
                  {site.label}
                </a>
              </div>
            </div>,
            host,
          )
        : null}
    </>
  );
}
