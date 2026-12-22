"use client";

import { useEffect } from "react";

type Slot = { col: number; top: number };

/**
 * Column plan for cards of the given heights, in feed order. Each card first goes to the shortest
 * column (so the newest posts run across the top), then cards below the first row are moved or
 * swapped between columns while that evens out where the columns end. Within a column, cards
 * keep feed order.
 */
export function planColumns(heights: number[], cols: number, gap: number): Slot[] {
  const n = heights.length;
  const size = heights.map((h) => h + gap);
  const col: number[] = [];
  const sum: number[] = Array.from({ length: cols }, () => 0);
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let k = 1; k < cols; k++) if (sum[k] < sum[c] - 0.5) c = k;
    col.push(c);
    sum[c] += size[i];
  }

  const spread = () => Math.max(...sum) - Math.min(...sum);
  for (let round = 0; round < 60; round++) {
    let best = spread() - 1;
    let apply: (() => void) | null = null;
    // Later posts first, so on a tie the move lands lower down the page.
    for (let i = n - 1; i >= cols; i--) {
      const a = col[i];
      for (let c = 0; c < cols; c++) {
        if (c === a) continue;
        sum[a] -= size[i];
        sum[c] += size[i];
        const moved = spread();
        sum[a] += size[i];
        sum[c] -= size[i];
        if (moved < best) {
          best = moved;
          apply = () => {
            sum[a] -= size[i];
            sum[c] += size[i];
            col[i] = c;
          };
        }
        for (let j = n - 1; j >= cols; j--) {
          if (col[j] !== c) continue;
          const d = size[i] - size[j];
          sum[a] -= d;
          sum[c] += d;
          const swapped = spread();
          sum[a] += d;
          sum[c] -= d;
          if (swapped < best) {
            best = swapped;
            apply = () => {
              sum[a] -= d;
              sum[c] += d;
              col[i] = c;
              col[j] = a;
            };
          }
        }
      }
    }
    if (!apply) break;
    apply();
  }

  const top: number[] = Array.from({ length: cols }, () => 0);
  return heights.map((_, i) => {
    const slot = { col: col[i], top: top[col[i]] };
    top[col[i]] += size[i];
    return slot;
  });
}

/**
 * Masonry for a server-rendered grid list (the LogBook feed). The CSS grid sets the columns; this
 * places each visible item in a column and row so the columns end close together. It re-runs when
 * the width, a card's height or the filter (`hidden` on items) changes. Without JS, or in one
 * column, the list stays a plain grid. Renders nothing.
 */
export function Masonry({ target }: { target: string }) {
  useEffect(() => {
    const list = document.querySelector<HTMLElement>(target);
    if (!list) return;
    const items = Array.from(list.children) as HTMLElement[];
    let frame = 0;

    const clear = () => {
      delete list.dataset.masonry;
      list.style.gridAutoRows = "";
      for (const el of items) {
        el.style.gridColumn = "";
        el.style.gridRow = "";
      }
    };

    const layout = () => {
      frame = 0;
      const style = getComputedStyle(list);
      const cols = style.gridTemplateColumns.split(" ").filter(Boolean).length;
      const shown = items.filter((el) => !el.hidden);
      if (cols < 2 || shown.length <= cols) return clear();
      const gap = parseFloat(style.columnGap) || 0;
      const heights = shown.map((el) => Math.ceil(el.getBoundingClientRect().height));
      const plan = planColumns(heights, cols, gap);
      // One grid row per pixel, coarser for a very long feed (browsers cap the number of rows).
      const tallest = Math.max(...plan.map((s, i) => s.top + heights[i]));
      const unit = Math.max(1, Math.ceil(tallest / 8000));
      list.style.gridAutoRows = `${unit}px`;
      list.dataset.masonry = "";
      shown.forEach((el, i) => {
        el.style.gridColumn = String(plan[i].col + 1);
        el.style.gridRow = `${Math.round(plan[i].top / unit) + 1} / span ${Math.ceil(heights[i] / unit)}`;
      });
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(layout);
    };

    layout();
    const sizes = new ResizeObserver(schedule);
    sizes.observe(list);
    for (const el of items) sizes.observe(el);
    const filter = new MutationObserver(schedule);
    filter.observe(list, { subtree: true, attributes: true, attributeFilter: ["hidden"] });

    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      filter.disconnect();
      clear();
    };
  }, [target]);

  return null;
}
