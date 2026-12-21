"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { MAIN_NAV, START_PROJECT, isActive } from "./nav";

export function DesktopNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="mx-auto hidden gap-0.5 min-[1181px]:flex">
      {MAIN_NAV.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={isActive(pathname, l.href) ? "page" : undefined}
          className="inline-flex min-h-11 items-center rounded-full px-3.5 text-[15px] font-semibold text-ink2! no-underline transition-colors hover:bg-accent-soft hover:text-ink! aria-[current=page]:bg-accent-soft aria-[current=page]:text-ink!"
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

const arrow = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** Phone/tablet menu (under 1181px). Closes on navigation and on Escape. */
export function MobileMenu() {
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
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => {
          setOpenedAt(pathname);
          setOpen((o) => !o);
        }}
        className="inline-flex size-12 cursor-pointer items-center justify-center rounded-full border-0 bg-accent-soft text-ink min-[1181px]:hidden"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8h16M4 16h16" />}
        </svg>
      </button>
      {open && (
        <nav
          id="site-menu"
          aria-label="Main"
          className="swap absolute inset-x-0 top-full flex flex-col gap-1 border-b border-line bg-bg px-5 pt-2 pb-7 min-[1181px]:hidden"
        >
          {MAIN_NAV.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(pathname, l.href) ? "page" : undefined}
              className="flex min-h-14 items-center justify-between border-b border-line font-display text-[28px] leading-[1.1] font-bold tracking-[-0.03em] text-ink! no-underline aria-[current=page]:text-accent!"
            >
              {l.label}
              {arrow}
            </Link>
          ))}
          <Link href={START_PROJECT.href} className="btn bp mt-5 min-h-14 text-[17px]">
            {START_PROJECT.label}
          </Link>
        </nav>
      )}
    </>
  );
}
