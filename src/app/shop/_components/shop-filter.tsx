"use client";

import { Fragment, useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import f from "@/components/ui/filter-bar.module.css";
import { STRING_DEFS } from "@/modules/site/strings";
import s from "../shop.module.css";

const EVENT = "shopfilter";

function subscribe(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(EVENT, cb);
  };
}

/** Sets (or clears, with "all") filter choices in the URL and tells every filter to re-read it. */
function choose(picks: Record<string, string>) {
  const url = new URL(window.location.href);
  for (const [param, v] of Object.entries(picks)) {
    if (v === "all") url.searchParams.delete(param);
    else url.searchParams.set(param, v);
  }
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(EVENT));
}

export type ShopFilterGroup = { param: string; label: string; options: { value: string; label: string }[] };

/**
 * One row of filter chips over the server-rendered grid: one group per filter (Drop, type), each
 * with "All" first and a count beside every choice. Each card carries `data-<param>`; a card shows
 * when it matches every chosen value. The choice lives in the URL so it can be shared. The row
 * scrolls sideways when it is wider than the screen. Without JS every product stays visible.
 */
export function ShopFilter({
  groups,
  items,
  target,
  empty,
  allLabel = STRING_DEFS["shop.filter.all"].default,
}: {
  groups: ShopFilterGroup[];
  /** Each product's value per filter, in grid order (for the counts). */
  items: Record<string, string>[];
  target: string;
  empty: string;
  /** The "All" choice (Admin → Texts). */
  allLabel?: string;
}) {
  const shown = groups.filter((g) => g.options.length > 1);
  const read = useCallback(() => {
    const q = new URLSearchParams(window.location.search);
    return groups
      .map((g) => {
        const v = q.get(g.param);
        return `${g.param}=${v && g.options.some((o) => o.value === v) ? v : "all"}`;
      })
      .join("&");
  }, [groups]);
  const key = useSyncExternalStore(subscribe, read, () => groups.map((g) => `${g.param}=all`).join("&"));
  const chosen = new URLSearchParams(key);
  const matches = (item: Record<string, string>, except?: string) =>
    groups.every((g) => {
      const v = chosen.get(g.param);
      return g.param === except || !v || v === "all" || item[g.param] === v;
    });
  // How many products a choice would show, given the other filters' choices.
  const count = (param: string, value: string) => items.filter((it) => matches(it, param) && (value === "all" || it[param] === value)).length;

  useEffect(() => {
    const list = document.querySelector(target);
    if (!list) return;
    const picks = new URLSearchParams(key);
    let visible = 0;
    for (const el of Array.from(list.children) as HTMLElement[]) {
      const match = groups.every((g) => {
        const v = picks.get(g.param);
        return !v || v === "all" || el.dataset[g.param] === v;
      });
      el.hidden = !match;
      if (match) visible++;
    }
    const e = document.querySelector<HTMLElement>(empty);
    if (e) e.hidden = visible > 0;
  }, [key, groups, target, empty]);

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

  if (!shown.length) return null;
  return (
    <div ref={box} className={`${f.scroller} ${s.filters}`}>
      <div className={f.row}>
        {shown.map((g, i) => (
          <Fragment key={g.param}>
            {i > 0 ? <span className={s.filterRule} aria-hidden="true" /> : null}
            <div className={f.row} role="group" aria-label={g.label}>
              {[{ value: "all", label: allLabel }, ...g.options].map((o) => (
                <button
                  key={o.value}
                  type="button"
                  className={f.chip}
                  aria-pressed={(chosen.get(g.param) ?? "all") === o.value}
                  onClick={() => choose({ [g.param]: o.value })}
                >
                  {o.label}
                  <span className={f.count}>{count(g.param, o.value)}</span>
                </button>
              ))}
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** "Show everything": clears every filter (shown in the grid's empty state). */
export function FilterReset({ params, label }: { params: string[]; label: string }) {
  return (
    <button type="button" className="btn bs" onClick={() => choose(Object.fromEntries(params.map((p) => [p, "all"])))}>
      {label}
    </button>
  );
}
