"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

export type HeroTab = { id: string; label: string; url: string; pastel: number; panel: ReactNode };

/**
 * The home hero tile: four tabs swap the product preview and the tile's pastel. Panels are
 * rendered on the server and passed in, so this component ships only the switching logic.
 */
export function HeroTabs({ tabs }: { tabs: HeroTab[] }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const cur = tabs[active];

  function onKey(e: KeyboardEvent) {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (active + dir + tabs.length) % tabs.length;
    setActive(next);
    refs.current[next]?.focus();
  }

  return (
    <div className="tile pastel" style={{ "--pc": `var(--p${cur.pastel})` } as CSSProperties}>
      <div className="tabs">
        <div role="tablist" aria-label="What we build" className="seg" onKeyDown={onKey}>
          {tabs.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              className="sg"
              id={`tab-${t.id}`}
              aria-selected={i === active}
              aria-controls="hero-panel"
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="fr top up" id="hero-panel" role="tabpanel" aria-labelledby={`tab-${cur.id}`}>
        <div className="bar">
          <span className="dot" />
          <span className="dot" />
          <span className="dot" />
          <span className="url">{cur.url}</span>
          <span className="tag hide-s">Sample data</span>
        </div>
        {tabs.map((t, i) => (
          <div key={t.id} hidden={i !== active} className={i === active ? "swap" : undefined}>
            {t.panel}
          </div>
        ))}
      </div>
    </div>
  );
}
