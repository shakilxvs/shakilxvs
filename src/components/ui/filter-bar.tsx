"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import s from "./filter-bar.module.css";

const EVENT = "filterchange";

function subscribe(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export type FilterOption = { value: string; label: string; count: number };

type Props = {
  /** Accessible name of the group, e.g. "Filter posts by type". */
  label: string;
  options: FilterOption[];
  /** Query-string key the choice syncs to, e.g. "type". */
  param: string;
  /** Selector of the list whose children carry `data-filter="a b c"`. */
  target: string;
  /** Selector of the element shown when nothing matches. */
  empty?: string;
};

/**
 * Filters a server-rendered list without re-rendering it: toggles `hidden` on children whose
 * `data-filter` lacks the chosen value, and mirrors the choice in the URL so it can be shared.
 * Without JS every item stays visible.
 */
export function FilterBar({ label, options, param, target, empty }: Props) {
  // The URL is the source of truth; the server snapshot is "all" (every item visible).
  const read = useCallback(() => {
    const v = new URLSearchParams(window.location.search).get(param);
    return v && options.some((o) => o.value === v) ? v : "all";
  }, [param, options]);
  const value = useSyncExternalStore(subscribe, read, () => "all");

  useEffect(() => {
    const list = document.querySelector(target);
    if (!list) return;
    let shown = 0;
    for (const el of Array.from(list.children) as HTMLElement[]) {
      const tags = (el.dataset.filter ?? "").split(" ");
      const match = value === "all" || tags.includes(value);
      el.hidden = !match;
      if (match) shown++;
    }
    if (empty) {
      const e = document.querySelector<HTMLElement>(empty);
      if (e) e.hidden = shown > 0;
    }
  }, [value, target, empty]);

  // Fade whichever edge has more chips past it.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const mark = () => {
      el.toggleAttribute("data-more-l", el.scrollLeft > 2);
      el.toggleAttribute("data-more-r", el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    mark();
    const ro = new ResizeObserver(mark);
    ro.observe(el);
    el.addEventListener("scroll", mark, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", mark);
    };
  }, []);

  // Keep the chosen chip in view (a shared link can pick one past the edge).
  useEffect(() => {
    const el = box.current;
    const btn = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !btn || el.scrollWidth <= el.clientWidth) return;
    const l = btn.offsetLeft;
    if (l < el.scrollLeft || l + btn.offsetWidth > el.scrollLeft + el.clientWidth) {
      el.scrollTo({ left: l - (el.clientWidth - btn.offsetWidth) / 2 });
    }
  }, [value]);

  function pick(v: string) {
    const url = new URL(window.location.href);
    if (v === "all") url.searchParams.delete(param);
    else url.searchParams.set(param, v);
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <div ref={box} className={s.scroller}>
      <div className={s.row} role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" className={s.chip} aria-pressed={value === o.value} onClick={() => pick(o.value)}>
            {o.label}
            <span className={s.count}>{o.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
