"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import s from "./hero-tabs.module.css";

export type HeroTab = { id: string; label: string; url: string; pastel: number; panel: ReactNode };

const RM_QUERY = "(prefers-reduced-motion: reduce)";
// Layout effects only run in the browser; on the server this is a no-op.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Eases the middle of each step and holds both ends, so every slide rests before the next one rises. */
function stepped(raw: number, steps: number) {
  const k = Math.min(Math.floor(raw), steps);
  const f = raw - k;
  const t = Math.min(1, Math.max(0, (f - 0.18) / 0.64));
  return k + t * t * (3 - 2 * t);
}

/**
 * The home showcase: a pastel tile with one browser frame per tab. On scroll the tile pins in the
 * middle of the screen and each frame rises over the one before, which settles back and dims (see
 * `.hs` in globals.css; the maths lives in CSS, this only writes `--p`). The tab pill follows, and a
 * tab click scrolls to that slide. With reduced motion, or a screen too short to pin it, the tabs
 * simply swap the frame. Panels are rendered on the server and passed in.
 */
export function HeroTabs({ tabs }: { tabs: HeroTab[] }) {
  const n = tabs.length;
  const [active, setActive] = useState(0);
  // "scroll": pinned and scroll-driven. "tabs": plain tabs (reduced motion or no room to pin).
  const [mode, setMode] = useState<"scroll" | "tabs">("scroll");
  const track = useRef<HTMLDivElement>(null);
  const tile = useRef<HTMLDivElement>(null);
  const seg = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeRef = useRef(0);
  const cur = tabs[active];

  // Pick the mode, and keep the pinned tile centred in the viewport.
  useIsoLayoutEffect(() => {
    const rm = window.matchMedia(RM_QUERY);
    const fit = () => {
      const el = tile.current;
      if (!el || n < 2) return setMode("tabs");
      // Pin the tile in the space under the sticky header. A tile taller than that space is cut
      // at the bottom (the frames already run past the tile's edge); too little space: plain tabs.
      const natural = el.scrollHeight;
      const hh = document.querySelector<HTMLElement>("[data-site-header]")?.offsetHeight ?? 0;
      const room = window.innerHeight - hh;
      const h = Math.min(natural, room - 24);
      el.style.setProperty("--hs-max", `${h}px`);
      el.style.setProperty("--hs-top", `${hh + Math.max(12, Math.round((room - h) / 2))}px`);
      setMode(rm.matches || h < 460 ? "tabs" : "scroll");
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (tile.current) ro.observe(tile.current);
    window.addEventListener("resize", fit);
    rm.addEventListener("change", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
      rm.removeEventListener("change", fit);
    };
  }, [n]);

  // Scroll progress → --p (0 … n-1) and the active tab. Listens only while the section is near.
  useEffect(() => {
    const el = track.current;
    const t = tile.current;
    if (!el || !t) return;
    if (mode !== "scroll") {
      t.style.setProperty("--p", String(activeRef.current));
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const top = parseFloat(getComputedStyle(t).getPropertyValue("--hs-top")) || 0;
      const dist = r.height - t.offsetHeight;
      const raw = dist > 0 ? Math.min(1, Math.max(0, (top - r.top) / dist)) * (n - 1) : 0;
      const p = stepped(raw, n - 1);
      t.style.setProperty("--p", p.toFixed(4));
      const a = Math.min(n - 1, Math.round(p));
      if (a !== activeRef.current) {
        activeRef.current = a;
        setActive(a);
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          window.addEventListener("scroll", onScroll, { passive: true });
          update();
        } else window.removeEventListener("scroll", onScroll);
      },
      { rootMargin: "50% 0px" },
    );
    io.observe(el);
    update();
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [mode, n]);

  // Slide the pill under the active tab, and keep it in view when the tab row scrolls. On phones
  // the tabs sit in two columns, so the pill follows the tab on both axes; it moves again when the
  // row's layout changes (a resize across the phone breakpoint).
  useIsoLayoutEffect(() => {
    const row = seg.current;
    const i = ind.current;
    if (!row || !i) return;
    const place = (smooth: boolean) => {
      const btn = refs.current[active];
      if (!btn) return;
      i.style.width = `${btn.offsetWidth}px`;
      i.style.height = `${btn.offsetHeight}px`;
      i.style.transform = `translate(${btn.offsetLeft}px, ${btn.offsetTop}px)`;
      if (row.scrollWidth > row.clientWidth) {
        const left = btn.offsetLeft - (row.clientWidth - btn.offsetWidth) / 2;
        row.scrollTo({ left, behavior: smooth ? "smooth" : "auto" });
      }
    };
    place(mode === "scroll");
    const ro = new ResizeObserver(() => place(false));
    ro.observe(row);
    return () => ro.disconnect();
  }, [active, mode]);

  const go = useCallback(
    (i: number) => {
      if (mode === "tabs") {
        activeRef.current = i;
        setActive(i);
        tile.current?.style.setProperty("--p", String(i));
        return;
      }
      const el = track.current;
      const t = tile.current;
      if (!el || !t) return;
      // Land in the middle of slide i's rest, where --p is exactly i.
      const top = parseFloat(getComputedStyle(t).getPropertyValue("--hs-top")) || 0;
      const dist = el.offsetHeight - t.offsetHeight;
      const y = window.scrollY + el.getBoundingClientRect().top - top + (i / (n - 1)) * dist;
      window.scrollTo({ top: Math.round(y), behavior: "smooth" });
    },
    [mode, n],
  );

  function onKey(e: KeyboardEvent) {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (active + dir + n) % n;
    go(next);
    refs.current[next]?.focus({ preventScroll: true });
  }

  return (
    <div ref={track} className="hs" data-mode={mode} style={{ "--n": n } as CSSProperties}>
      <div ref={tile} className="tile pastel hs-pin" style={{ "--pc": `var(--p${cur.pastel})`, "--p": 0 } as CSSProperties}>
        <div className="tabs">
          <div ref={seg} role="tablist" aria-label="What we build" className={`seg hs-seg ${s.seg}`} onKeyDown={onKey}>
            <span ref={ind} className="hs-ind" aria-hidden="true" />
            {tabs.map((t, i) => (
              <button
                key={t.id}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="tab"
                className={`sg ${s.tab}`}
                id={`tab-${t.id}`}
                aria-selected={i === active}
                aria-controls={`panel-${t.id}`}
                tabIndex={i === active ? 0 : -1}
                onClick={() => go(i)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="hs-stack">
          {tabs.map((t, i) => (
            <div
              key={t.id}
              className="fr top hs-card"
              id={`panel-${t.id}`}
              role="tabpanel"
              aria-labelledby={`tab-${t.id}`}
              aria-hidden={i !== active || undefined}
              inert={i !== active || undefined}
              data-on={i === active || undefined}
              style={{ "--i": i } as CSSProperties}
            >
              <div className="bar">
                <span className="dot" />
                <span className="dot" />
                <span className="dot" />
                <span className="url">{t.url}</span>
              </div>
              {t.panel}
            </div>
          ))}
        </div>
      </div>
      <div className="hs-run" aria-hidden="true" />
    </div>
  );
}
