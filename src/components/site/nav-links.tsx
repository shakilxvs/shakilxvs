"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { isActive, type MenuItem, type MenuLink } from "./nav";

const TOP =
  "relative inline-flex min-h-11 items-center rounded-[8px] px-3 text-[15px] font-[560] text-ink2! no-underline transition-colors hover:text-ink! aria-[current=page]:text-ink! after:absolute after:inset-x-3 after:bottom-1.5 after:h-[2px] after:rounded-full after:bg-accent after:opacity-0 after:transition-opacity aria-[current=page]:after:opacity-100";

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
            <ul className="invisible absolute top-full left-0 z-30 m-0 min-w-[220px] list-none rounded-[12px] border border-line bg-surface p-1.5 opacity-0 shadow-[var(--sh1)] transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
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
          <Link
            key={l.href}
            href={l.href}
            aria-current={isActive(pathname, l.href) ? "page" : undefined}
            className={TOP}
          >
            {l.label}
          </Link>
        ),
      )}
    </nav>
  );
}

const arrow = (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    aria-hidden="true"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** Phone/tablet menu (under 1181px). Closes on navigation and on Escape. */
export function MobileMenu({
  items,
  cta,
  labels = { nav: "Main", open: "Open menu", close: "Close menu" },
}: {
  items: MenuItem[];
  cta: MenuLink | null;
  labels?: { nav: string; open: string; close: string };
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);

  // Close when the route changes (state reset during render, no effect needed).
  if (open && openedAt !== pathname) {
    setOpen(false);
    setOpenedAt(pathname);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="site-menu"
        aria-label={open ? labels.close : labels.open}
        onClick={() => {
          setOpenedAt(pathname);
          setOpen((o) => !o);
        }}
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-[10px] border-0 bg-transparent text-ink shadow-[inset_0_0_0_1.5px_var(--line)] min-[1181px]:hidden"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8h16M4 16h16" />}
        </svg>
      </button>
      {open && (
        <nav
          id="site-menu"
          aria-label={labels.nav}
          className="swap absolute inset-x-0 top-full flex flex-col gap-1 border-b border-line bg-bg px-5 pt-2 pb-7 min-[1181px]:hidden"
        >
          {items.map((l) => (
            <Fragment key={l.href}>
              <Link
                href={l.href}
                aria-current={isActive(pathname, l.href) ? "page" : undefined}
                className="flex min-h-14 items-center justify-between border-b border-line font-display text-[28px] leading-[1.1] font-[720] [font-stretch:112%] tracking-[-0.025em] text-ink! no-underline aria-[current=page]:text-accent!"
              >
                {l.label}
                {arrow}
              </Link>
              {l.children.map((c) => (
                <Link
                  key={c.href}
                  href={c.href}
                  aria-current={isActive(pathname, c.href) ? "page" : undefined}
                  className="flex min-h-12 items-center border-b border-line pl-5 text-[18px] font-semibold text-ink2! no-underline aria-[current=page]:text-accent!"
                >
                  {c.label}
                </Link>
              ))}
            </Fragment>
          ))}
          {cta ? (
            <Link href={cta.href} className="btn bp mt-5 min-h-14 text-[17px]">
              {cta.label}
            </Link>
          ) : null}
        </nav>
      )}
    </>
  );
}
