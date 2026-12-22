"use client";

import { useEffect, useRef } from "react";

/**
 * Stops the moving packets of the nearest [data-flow] figure while it is off-screen, so nothing
 * animates where nobody can see it. No button: the owner wants the drawing to always play.
 * Reduced motion shows a still frame (CSS), so there is nothing to stop there.
 */
export function FlowControl() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const fig = ref.current?.closest("[data-flow]");
    if (!fig) return;
    const io = new IntersectionObserver(([e]) => fig.toggleAttribute("data-paused", !e.isIntersecting), { rootMargin: "80px" });
    io.observe(fig);
    return () => io.disconnect();
  }, []);
  return <span ref={ref} hidden />;
}
