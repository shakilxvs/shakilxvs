"use client";

import { useEffect } from "react";

const STAGGER_MS = 80;
const MAX_STAGGER = 4;
const KEYFRAMES: Keyframe[] = [
  { opacity: 0, filter: "blur(12px)", transform: "translate3d(0, 18px, 0)" },
  { opacity: 1, filter: "blur(0px)", transform: "translate3d(0, 0, 0)" },
];
const TIMING: KeyframeAnimationOptions = { duration: 760, easing: "cubic-bezier(0.2, 0.8, 0.1, 1)", fill: "both" };

/**
 * Site-wide scroll reveal for every `.rv` element: a blur-fade that plays once, as the element
 * enters. Only elements that start below the fold are held back, so content in view on load, or
 * with the script blocked, always shows. Siblings that enter together are staggered.
 *
 * Held-back elements carry a paused Web Animation, not a class or attribute: sections that hydrate
 * after this runs (streamed or behind a loading boundary) then match their server HTML exactly.
 * Renders nothing; new `.rv` elements (client navigation, streamed sections) are picked up too.
 */
export function Reveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window) || !("animate" in Element.prototype)) return;
    // Inside the site editor's preview every section shows at once.
    if (window.self !== window.top) return;

    const seen = new WeakSet<Element>();
    const waiting = new Map<Element, Animation>();

    const show = (els: Element[]) => {
      const byParent = new Map<Element | null, number>();
      for (const el of els) {
        const a = waiting.get(el);
        if (!a) continue;
        waiting.delete(el);
        const n = byParent.get(el.parentElement) ?? 0;
        byParent.set(el.parentElement, n + 1);
        a.effect?.updateTiming({ delay: Math.min(n, MAX_STAGGER) * STAGGER_MS });
        a.play();
        // Done: drop the effect so the element is back to its own styles (hover lifts etc.).
        a.finished.then(() => a.cancel()).catch(() => {});
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const inView = entries.filter((e) => e.isIntersecting).map((e) => e.target);
        inView.forEach((el) => io.unobserve(el));
        if (inView.length) show(inView);
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );

    const scan = () => {
      const vh = window.innerHeight;
      document.querySelectorAll<HTMLElement>(".rv").forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        // Already on screen (or above it): leave it alone.
        if (el.getBoundingClientRect().top < vh * 0.92) return;
        const a = el.animate(KEYFRAMES, TIMING);
        a.pause();
        waiting.set(el, a);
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
      // Unhide anything still waiting, so a remount (or React's dev double-mount) starts clean.
      waiting.forEach((a) => a.cancel());
      waiting.clear();
    };
  }, []);
  return null;
}
