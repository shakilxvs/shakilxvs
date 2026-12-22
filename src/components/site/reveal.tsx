"use client";

import { useEffect } from "react";

const STAGGER_MS = 80;
const MAX_STAGGER = 4;
const DONE_MS = 1200;

/**
 * Site-wide scroll reveal for every `.rv` element: a blur-fade that plays once, as the element
 * enters. Only elements that start below the fold are hidden (`.rv-wait`), so content in view on
 * load, or with the script blocked, always shows. Siblings that enter together are staggered.
 * Renders nothing; new `.rv` elements (client navigation, streamed sections) are picked up too.
 */
export function Reveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;

    const show = (els: Element[]) => {
      const byParent = new Map<Element | null, number>();
      for (const el of els) {
        const n = byParent.get(el.parentElement) ?? 0;
        byParent.set(el.parentElement, n + 1);
        const h = el as HTMLElement;
        h.style.setProperty("--rv-delay", `${Math.min(n, MAX_STAGGER) * STAGGER_MS}ms`);
        h.classList.add("rv-go");
        h.classList.remove("rv-wait");
        window.setTimeout(() => {
          h.classList.remove("rv-go");
          h.style.removeProperty("--rv-delay");
        }, DONE_MS + Math.min(n, MAX_STAGGER) * STAGGER_MS);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting).map((e) => e.target);
        seen.forEach((el) => io.unobserve(el));
        if (seen.length) show(seen);
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );

    const scan = () => {
      const vh = window.innerHeight;
      document.querySelectorAll<HTMLElement>(".rv:not([data-rv])").forEach((el) => {
        el.dataset.rv = "";
        // Already on screen (or above it): leave it alone.
        if (el.getBoundingClientRect().top < vh * 0.92) return;
        el.classList.add("rv-wait");
        io.observe(el);
      });
    };

    let frame = 0;
    const mo = new MutationObserver(() => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          scan();
        });
    });
    scan();
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
      cancelAnimationFrame(frame);
      // Unhide anything still waiting, so a remount (or React's dev double-mount) rescans it
      // instead of leaving it hidden with no observer.
      document.querySelectorAll<HTMLElement>(".rv.rv-wait").forEach((el) => {
        el.classList.remove("rv-wait");
        delete el.dataset.rv;
      });
    };
  }, []);
  return null;
}
