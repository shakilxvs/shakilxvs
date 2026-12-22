/**
 * Layout probes run in the page with `page.evaluate(fn)`: each is self-contained (no imports, no
 * closures) because Playwright sends the function's source to the browser.
 */

/**
 * Elements that hide their overflow (hidden or clip) and cut off their own text: a filter row
 * squeezed to a 4px strip, a line mask that crops descenders, a numeral spilling out of a 30px
 * badge. Scrollers (overflow auto), line clamps and single-line ellipses cut on purpose and are
 * allowed, as is the pinned showcase tile, which hides the cards waiting to slide in.
 */
export function clippedText(): string[] {
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("body *")) {
    const s = getComputedStyle(el);
    const clipY = s.overflowY === "hidden" || s.overflowY === "clip";
    const clipX = s.overflowX === "hidden" || s.overflowX === "clip";
    if (!clipY && !clipX) continue;
    if (el.closest(".sr-only, [aria-hidden='true'], [hidden], template, dialog:not([open])")) continue;
    if (el.closest("input[name='website'], [data-honeypot]")) continue;
    if (el.matches(".hs-pin")) continue;
    if (s.display === "none" || s.visibility === "hidden" || s.textOverflow === "ellipsis") continue;
    if (s.webkitLineClamp && s.webkitLineClamp !== "none") continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue; // visually hidden pattern
    if (!(el.innerText || "").trim()) continue;
    const dy = el.scrollHeight - el.clientHeight;
    const dx = el.scrollWidth - el.clientWidth;
    if ((clipY && dy > 3) || (clipX && dx > 3)) {
      const cls = String(el.className).split(/\s+/).filter(Boolean).slice(0, 2).join(".");
      out.push(
        `${el.tagName.toLowerCase()}${cls ? "." + cls : ""} ${clipY && dy > 3 ? `h ${el.clientHeight}<${el.scrollHeight}` : `w ${el.clientWidth}<${el.scrollWidth}`} "${(el.innerText || "").trim().slice(0, 30).replace(/\s+/g, " ")}"`,
      );
    }
  }
  return out;
}

/**
 * The page itself scrolls sideways, with the widest elements that stick out past the viewport.
 * Anything inside its own scroller (a wide table in an overflow-x box) is fine and not reported.
 */
export function pageOverflow(): string[] {
  const vw = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth <= vw + 1) return [];
  const scrolls = (el: Element | null) => {
    for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement) {
      const x = getComputedStyle(p).overflowX;
      if (x === "auto" || x === "scroll" || x === "hidden" || x === "clip") return true;
    }
    return false;
  };
  const wide = [...document.querySelectorAll<HTMLElement>("body *")]
    .filter((el) => el.getBoundingClientRect().right > vw + 1 && el.getBoundingClientRect().width > 0 && !scrolls(el))
    // The outermost offender explains the rest: drop elements inside another one.
    .filter((el, _i, all) => !all.some((o) => o !== el && o.contains(el)))
    .slice(0, 3)
    .map((el) => {
      const cls = String(el.className).split(/\s+/).filter(Boolean).slice(0, 2).join(".");
      return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""} right ${Math.round(el.getBoundingClientRect().right)}`;
    });
  // No box sticks out: a pseudo-element (a hidden tooltip) or an absolutely positioned child of a
  // scroller with no positioned ancestor inside it is widening the page.
  return [`page ${vw}<${document.documentElement.scrollWidth}: ${wide.length ? wide.join(", ") : "a pseudo-element or an escaped absolute child"}`];
}
