"use client";

import { useEffect, useRef, useState } from "react";
import x from "./flow-control.module.css";

/**
 * Pause/play for the moving packets of the nearest [data-flow] figure (WCAG 2.2.2), and stops them
 * while the figure is off-screen. Hidden with reduced motion, where nothing moves.
 */
export function FlowControl({ pauseLabel, playLabel }: { pauseLabel: string; playLabel: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const fig = ref.current?.closest("[data-flow]");
    if (!fig) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "80px" });
    io.observe(fig);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const fig = ref.current?.closest("[data-flow]");
    fig?.toggleAttribute("data-paused", paused || !visible);
  }, [paused, visible]);

  return (
    <button ref={ref} type="button" className={x.btn} aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
        {paused ? <path d="M4 2.5v11l9-5.5z" fill="currentColor" /> : <path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor" />}
      </svg>
      <span>{paused ? playLabel : pauseLabel}</span>
    </button>
  );
}
