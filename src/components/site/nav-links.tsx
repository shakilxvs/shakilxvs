"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import s from "./header.module.css";
import { isActive, type MenuItem, type MenuLink } from "./nav";

const TOP =
  "relative inline-flex min-h-11 items-center rounded-[10px] px-3 text-[15px] font-[560] text-[var(--hd-ink2)]! no-underline transition-colors hover:bg-[color-mix(in_oklab,var(--ink)_5%,transparent)] hover:text-[var(--hd-ink)]! aria-[current=page]:text-[var(--hd-ink)]! after:absolute after:inset-x-3 after:bottom-1.5 after:h-[2px] after:rounded-full after:bg-accent after:opacity-0 after:transition-opacity aria-[current=page]:after:opacity-100";

/** Desktop menu. Items with sub-items open a small panel on hover or keyboard focus (CSS only). */
export function DesktopNav({ items, label = "Main" }: { items: MenuItem[]; label?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="mx-auto hidden gap-0.5 min-[1181px]:flex">
      {items.map((l) =>
        l.children.length ? (
          <div key={l.href} className="group relative">
            <Link href={l.href} aria-current={isActive(pathname, l.href) ? "page" : undefined} className={TOP}>
              {l.label}
            </Link>
            <ul className="invisible absolute top-[calc(100%+6px)] left-0 z-30 m-0 min-w-[220px] list-none rounded-[14px] border border-line bg-surface p-1.5 opacity-0 shadow-[var(--sh1)] transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 before:absolute before:inset-x-0 before:-top-2 before:h-2">
              {l.children.map((c) => (
                <li key={c.href}>
                  <Link
                    href={c.href}
                    aria-current={isActive(pathname, c.href) ? "page" : undefined}
                    className="flex min-h-11 items-center rounded-[8px] px-3 text-[15px] font-[560] text-ink2! no-underline hover:bg-accent-soft hover:text-ink! aria-[current=page]:text-ink!"
                  >
                    {c.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <Link key={l.href} href={l.href} aria-current={isActive(pathname, l.href) ? "page" : undefined} className={TOP}>
            {l.label}
          </Link>
        ),
      )}
    </nav>
  );
}

const arrow = (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/**
 * Phone and tablet menu (under 1181px): a full-screen sheet under the floating bar. While it is
 * open the page behind is locked (no scroll) and inert (no focus, no clicks, hidden from screen
 * readers), the assistant launcher hides, and Escape or any link closes it.
 */
export function MobileMenu({
  items,
  cta,
  email,
  labels = { nav: "Main", open: "Open menu", close: "Close menu" },
}: {
  items: MenuItem[];
  cta: MenuLink | null;
  email?: string;
  labels?: { nav: string; open: string; close: string };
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
    // Everything beside the header (main, footer, launcher, announcement) goes inert.
    const others = host.parentElement
      ? (Array.from(host.parentElement.children).filter((el) => el !== host && !el.hasAttribute("inert")) as HTMLElement[])
      : [];
    others.forEach((el) => el.setAttribute("inert", ""));
    host.setAttribute("data-menu", "");
    root.setAttribute("data-menu", "");
    const frame = requestAnimationFrame(() => sheet.current?.querySelector<HTMLElement>("a")?.focus());

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    // Back on a wide screen (rotation, resize): the sheet is hidden there, so close it too.
    const wide = window.matchMedia("(min-width: 1181px)");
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
  let i = 0;

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="site-menu"
        aria-label={open ? labels.close : labels.open}
        onClick={() => {
          // The sheet renders into the <header>, outside the bar: the bar's backdrop-filter
          // would make it the containing block of a fixed-position child.
          setHost(button.current?.closest<HTMLElement>("[data-site-header]") ?? null);
          setOpenedAt(pathname);
          setOpen((o) => !o);
        }}
        className={s.icon}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8h16M4 16h16" />}
        </svg>
      </button>
      {open && host
        ? createPortal(
            <div ref={sheet} className={s.sheet}>
              <nav id="site-menu" aria-label={labels.nav} className={s.sheetNav}>
                {items.map((l) => (
                  <Fragment key={l.href}>
                    <Link
                      href={l.href}
                      aria-current={isActive(pathname, l.href) ? "page" : undefined}
                      className={s.big}
                      style={{ "--i": i++ } as React.CSSProperties}
                      onClick={close}
                    >
                      {l.label}
                      {arrow}
                    </Link>
                    {l.children.map((c) => (
                      <Link
                        key={c.href}
                        href={c.href}
                        aria-current={isActive(pathname, c.href) ? "page" : undefined}
                        className={s.sub}
                        style={{ "--i": i++ } as React.CSSProperties}
                        onClick={close}
                      >
                        {c.label}
                      </Link>
                    ))}
                  </Fragment>
                ))}
              </nav>
              {cta || email ? (
                <div className={s.sheetFoot}>
                  {cta ? (
                    <Link href={cta.href} className={`btn bp ${s.sheetCta}`} onClick={close}>
                      {cta.label}
                    </Link>
                  ) : null}
                  {email ? (
                    <a href={`mailto:${email}`} className={s.mail}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <path d="M3.5 6.5l8.5 6 8.5-6" />
                      </svg>
                      {email}
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>,
            host,
          )
        : null}
    </>
  );
}
