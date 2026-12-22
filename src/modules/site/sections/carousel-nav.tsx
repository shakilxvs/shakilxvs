"use client";

import { useEffect, useState } from "react";

/**
 * Previous / next for a scroll-snap list (the testimonial carousel). The list itself scrolls
 * by touch, trackpad and keyboard; these buttons move it one card at a time. No autoplay.
 */
export function CarouselNav({ target, label }: { target: string; label: string }) {
  const [edge, setEdge] = useState<{ start: boolean; end: boolean }>({ start: true, end: false });
  useEffect(() => {
    const el = document.getElementById(target);
    if (!el) return;
    const on = () => setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    on();
    el.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      el.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, [target]);
  const move = (dir: 1 | -1) => {
    const el = document.getElementById(target);
    const card = el?.querySelector("li");
    if (!el || !card) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * (card.getBoundingClientRect().width + 20), behavior: smooth ? "smooth" : "auto" });
  };
  return (
    <div className="cms-car-nav" role="group" aria-label={label}>
      <button type="button" className="btn bs" onClick={() => move(-1)} disabled={edge.start} aria-controls={target}>
        <span aria-hidden="true">←</span>
        <span className="sr-only">Previous</span>
      </button>
      <button type="button" className="btn bs" onClick={() => move(1)} disabled={edge.end} aria-controls={target}>
        <span aria-hidden="true">→</span>
        <span className="sr-only">Next</span>
      </button>
    </div>
  );
}
