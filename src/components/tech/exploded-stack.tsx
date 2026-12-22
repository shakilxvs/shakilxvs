import type { CSSProperties } from "react";
import { isoClass as s, box, cyl, esc, f, flat, plate, proj, tile } from "./iso";
import { FlowControl } from "./flow-control";
import x from "./exploded-stack.module.css";
import type { LayerKind } from "./layer-kinds";

export { LAYER_KINDS, type LayerKind } from "./layer-kinds";

export type StackLayer = { kind: LayerKind; label: string; sub: string; stack: string[] };

const H = 80; // plate half-size, local units
const GAP = [0, 128, 128, 140, 138];

/** What sits on each kind of plate. `k` holds the CMS-chosen technologies, drawn in fixed slots. */
function content(kind: LayerKind, k: string[], cx: number, cy: number): string {
  switch (kind) {
    case "channels":
      return flat(cx, cy, k.slice(0, 6).map((key, i) => tile(-58 + (i % 3) * 40, -44 + Math.floor(i / 3) * 46, 32, key)).join(""));
    case "apps": {
      const bx = -58, by = -34;
      let g = `<rect x="${bx}" y="${by}" width="82" height="66" rx="6" class="${s.mist} ${s.stHair}"/>`;
      g += `<line x1="${bx}" y1="${by + 11}" x2="${bx + 82}" y2="${by + 11}" class="${s.stHair}"/>`;
      g += `<rect x="${bx + 8}" y="${by + 18}" width="40" height="7" rx="3" class="${s.accent}"/>`;
      g += `<rect x="${bx + 8}" y="${by + 30}" width="62" height="5" rx="2.5" class="${s.r}"/>`;
      g += `<rect x="${bx + 8}" y="${by + 39}" width="48" height="5" rx="2.5" class="${s.r}"/>`;
      g += `<rect x="${bx + 8}" y="${by + 49}" width="28" height="11" rx="4" class="${s.l}"/>`;
      g += `<rect x="31" y="-44" width="32" height="58" rx="8" class="${s.mist} ${s.stHair}"/>`;
      g += `<rect x="37" y="-35" width="20" height="15" rx="3" class="${s.accent}"/>`;
      g += `<rect x="37" y="-15" width="20" height="4" rx="2" class="${s.r}"/><rect x="37" y="-8" width="14" height="4" rx="2" class="${s.r}"/>`;
      g += k.slice(0, 4).map((key, i) => tile(-46 + i * 31, 42, 26, key)).join("");
      return flat(cx, cy, g);
    }
    case "api": {
      const [hub, ...rest] = k;
      const sats: [number, number][] = [[-62, -62], [8, -58], [-58, 8], [30, 30]];
      let g = "";
      rest.slice(0, 4).forEach((_, i) => {
        const [sx, sy] = sats[i];
        g += `<line x1="${sx + 16}" y1="${sy + 16}" x2="0" y2="0" class="${s.stDash}"/>`;
      });
      g += rest.slice(0, 4).map((key, i) => tile(sats[i][0], sats[i][1], 32, key)).join("");
      if (hub) g += tile(-19, -19, 38, hub, { fill: s.l });
      return flat(cx, cy, g);
    }
    case "services": {
      const spots: [number, number, number][] = [[-34, 8, 30], [4, 30, 30], [40, -2, 28]];
      let g = flat(cx, cy, k.slice(0, 3).map((key, i) => tile(spots[i][0], spots[i][1], spots[i][2], key)).join(""));
      g += box(cx, cy, -62, -66, 30, 44, 40, { slots: 2 });
      g += box(cx, cy, -24, -66, 30, 44, 40, { slots: 2 });
      g += box(cx, cy, 14, -66, 30, 44, 26, { slots: 1 });
      return g;
    }
    case "data": {
      const [big, mid, ...tiles] = k;
      let g = flat(cx, cy, tiles.slice(0, 1).map((key) => tile(30, 30, 30, key)).join(""));
      g += cyl(cx, cy, -46, -40, 14, 18);
      g += cyl(cx, cy, 30, -26, 17, 26, mid ? { logo: mid } : {});
      g += cyl(cx, cy, -18, 4, 22, 34, big ? { logo: big } : {});
      return g;
    }
  }
}

/**
 * The hero drawing: the layers of a product pulled apart like an exploded engineering view, with
 * real logos on each plate and amber packets flowing down the pipes. Plates assemble once on load;
 * packets always play (the owner's choice: no pause button), stop off-screen, and are off with
 * reduced motion or when `animate` is false (a still frame). `speed` scales the pace (1 = designed).
 */
export function ExplodedStack({ layers, alt, animate = true, speed = 1 }: { layers: StackLayer[]; alt: string; animate?: boolean; speed?: number }) {
  const L = layers.slice(0, 5);
  if (!L.length) return null;
  const cx = 200, top = 112;
  const ys: number[] = [];
  L.forEach((_, i) => ys.push(i ? ys[i - 1] + GAP[i] : top));
  const mid = (ys[0] + ys[L.length - 1]) / 2;
  const height = ys[L.length - 1] + 120;

  // The dotted backdrop is one pattern, not hundreds of circles: a smaller page and a cheaper paint.
  let svg = `<defs><pattern id="es-dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.1" class="${s.dot}"/></pattern></defs>`;
  svg += `<rect width="600" height="${height}" fill="url(#es-dots)" class="${x.grid}"/>`;
  for (let i = L.length - 1; i >= 0; i--) {
    const cy = ys[i];
    const layer = L[i];
    let g = plate(cx, cy, H, 10) + content(layer.kind, layer.stack, cx, cy);
    if (i > 0) {
      for (const [lx, ly, d] of [[70, -70, 0], [-70, 70, 0.9]] as const) {
        const [x1, y1] = proj(cx, ys[i - 1], lx, ly);
        const [x2, y2] = proj(cx, cy, lx, ly);
        g += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" class="${s.pipe}"/>`;
        g += `<circle cx="${f(x2)}" cy="${f(y2)}" r="3.2" class="${s.top} ${s.pipe}"/>`;
        g += `<circle class="${x.pk} ${s.signal} ${s.st}" style="--dy:${f(y2 - y1)}px;animation-delay:${(i * 0.37 + d).toFixed(2)}s" cx="${f(x1)}" cy="${f(y1)}" r="3.6"/>`;
      }
    }
    const [rx, ry] = proj(cx, cy, H, -H);
    const lx = cx + 176;
    g += `<line x1="${f(rx + 4)}" y1="${f(ry)}" x2="${lx}" y2="${f(ry)}" class="${s.leader}"/><circle cx="${f(rx)}" cy="${f(ry)}" r="2.6" class="${s.ink}"/>`;
    g += `<text x="${lx + 8}" y="${f(ry - 2)}" class="${s.label} ${x.label}">${esc(layer.label)}</text>`;
    if (layer.sub) g += `<text x="${lx + 8}" y="${f(ry + 18)}" class="${s.sub} ${x.sub}">${esc(layer.sub)}</text>`;
    svg += `<g class="${x.ly}" style="--dy:${f(mid - cy)}px">${g}</g>`;
  }

  return (
    <figure
      className={x.fig}
      data-flow
      data-still={animate ? undefined : ""}
      role="img"
      aria-label={alt}
      style={speed !== 1 ? ({ "--flow-speed": String(speed) } as CSSProperties) : undefined}
    >
      <svg viewBox={`0 0 600 ${height}`} className={x.svg} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: svg }} />
      {animate ? <FlowControl /> : null}
    </figure>
  );
}
