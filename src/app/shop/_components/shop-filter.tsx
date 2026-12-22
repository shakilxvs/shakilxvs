"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { STRING_DEFS } from "@/modules/site/strings";

const EVENT = "shopfilter";

function subscribe(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export type ShopFilterGroup = { param: string; label: string; options: { value: string; label: string }[] };

/**
 * Two (or more) filters over the server-rendered grid. Each card carries `data-<param>`;
 * a card shows when it matches every chosen value. The choice lives in the URL so it can be
 * shared. Without JS every product stays visible.
 */
export function ShopFilter({
  groups,
  target,
  empty,
  allLabel = STRING_DEFS["shop.filter.all"].default,
}: {
  groups: ShopFilterGroup[];
  target: string;
  empty: string;
  /** The "All" choice (Admin → Texts). */
  allLabel?: string;
}) {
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

  useEffect(() => {
    const list = document.querySelector(target);
    if (!list) return;
    const picks = new URLSearchParams(key);
    let shown = 0;
    for (const el of Array.from(list.children) as HTMLElement[]) {
      const match = groups.every((g) => {
        const v = picks.get(g.param);
        return !v || v === "all" || el.dataset[g.param] === v;
      });
      el.hidden = !match;
      if (match) shown++;
    }
    const e = document.querySelector<HTMLElement>(empty);
    if (e) e.hidden = shown > 0;
  }, [key, groups, target, empty]);

  function pick(param: string, v: string) {
    const url = new URL(window.location.href);
    if (v === "all") url.searchParams.delete(param);
    else url.searchParams.set(param, v);
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
      {groups.map((g) =>
        g.options.length > 1 ? (
          <div key={g.param} className="seg" role="group" aria-label={g.label}>
            <button type="button" className="sg" aria-pressed={chosen.get(g.param) === "all"} onClick={() => pick(g.param, "all")}>
              {allLabel}
            </button>
            {g.options.map((o) => (
              <button key={o.value} type="button" className="sg" aria-pressed={chosen.get(g.param) === o.value} onClick={() => pick(g.param, o.value)}>
                {o.label}
              </button>
            ))}
          </div>
        ) : null,
      )}
    </div>
  );
}
