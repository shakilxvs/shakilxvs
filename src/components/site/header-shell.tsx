"use client";

import { useEffect, useRef } from "react";
import s from "./header.module.css";

/**
 * The <header> element and its scroll state. Past 8px of scroll it sets data-scrolled, which only
 * restyles the bar (the header's height never changes, so the page does not move).
 */
export function HeaderShell({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      el.toggleAttribute("data-scrolled", window.scrollY > 8);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <header ref={ref} className={s.header} data-site-header>
      {children}
    </header>
  );
}
