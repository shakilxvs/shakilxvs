/**
 * Isometric drawing kit for the "Exploded view" visuals. Builds SVG markup strings from constant
 * geometry; every fill and stroke is a class bound to a theme token (iso.module.css), so a drawing
 * follows light and dark without JS. Text passed in is escaped. Server-only: the logo paths it
 * reads stay out of client bundles.
 */
import { TECH_ICON_FILES } from "@/modules/tech/icon-files";
import { findTech } from "@/modules/tech/registry";
import s from "./iso.module.css";

export const C = 0.8660254;
export const S = 0.5;
export const f = (n: number) => Math.round(n * 10) / 10;
export type Pt = [number, number];

export const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Local plate coordinates (x right-down, y left-down, z up) to screen. */
export function proj(cx: number, cy: number, x: number, y: number, z = 0): Pt {
  return [cx + C * (x - y), cy + S * (x + y) - z];
}
export const pts = (a: Pt[]) => a.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");

/** A group whose children are drawn flat on a plate, in local coordinates. */
export const flat = (cx: number, cy: number, inner: string, z = 0) =>
  `<g transform="matrix(${C},${S},${-C},${S},${f(cx)},${f(cy - z)})">${inner}</g>`;

/** A technology's logo as a path (24-unit icon scaled to `size`), or its initials when it has none. */
export function logo(key: string, x: number, y: number, size: number, cls: string = s.ink): string {
  const tech = findTech(key);
  const file = tech?.icon ? TECH_ICON_FILES[tech.icon] : undefined;
  if (file) return `<use href="${file}#i" x="${f(x)}" y="${f(y)}" width="${f(size)}" height="${f(size)}" class="${cls}"/>`;
  const label = esc((tech?.name ?? key).replace(/[^A-Za-z0-9]/g, "").slice(0, 2));
  return `<text x="${f(x + size / 2)}" y="${f(y + size * 0.68)}" text-anchor="middle" font-size="${f(size * 0.62)}" class="${s.label}">${label}</text>`;
}

/** A rounded slab centred at cx,cy (half-size h, thickness t). */
export function plate(cx: number, cy: number, h: number, t: number, o: { r?: number; top?: string; side?: string } = {}): string {
  const r = o.r ?? 14;
  const rect = (cls: string) => `<rect x="${-h}" y="${-h}" width="${2 * h}" height="${2 * h}" rx="${r}" class="${cls}"/>`;
  let out = "";
  for (let i = t; i > 0; i -= 2) out += flat(cx, cy + i, rect(o.side ?? s.r));
  out += flat(cx, cy + t, rect(`${s.none} ${s.stFaint}`));
  out += flat(cx, cy, rect(`${o.top ?? s.top} ${s.stHair}`));
  return out;
}

/** A standing box on a plate: footprint (x, y, w, d) in local units, height hgt. Slots draw a server face. */
export function box(cx: number, cy: number, x: number, y: number, w: number, d: number, hgt: number, o: { top?: string; slots?: number; topLogo?: [string, number] } = {}): string {
  const A = proj(cx, cy, x, y), B = proj(cx, cy, x + w, y), Cc = proj(cx, cy, x + w, y + d), D = proj(cx, cy, x, y + d);
  const up = ([px, py]: Pt): Pt => [px, py - hgt];
  let out = `<polygon points="${pts([D, Cc, up(Cc), up(D)])}" class="${s.l} ${s.st}"/>`;
  out += `<polygon points="${pts([Cc, B, up(B), up(Cc)])}" class="${s.r} ${s.st}"/>`;
  out += `<polygon points="${pts([up(A), up(B), up(Cc), up(D)])}" class="${o.top ?? s.top} ${s.st}"/>`;
  for (let i = 1; i <= (o.slots ?? 0); i++) {
    const k = (hgt / ((o.slots ?? 0) + 1)) * i;
    const at = (u: number): Pt => [D[0] + (Cc[0] - D[0]) * u, D[1] + (Cc[1] - D[1]) * u - k];
    const [a, b, led] = [at(0.12), at(0.62), at(0.82)];
    out += `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" class="${s.st}" stroke-linecap="round"/>`;
    out += `<circle cx="${f(led[0])}" cy="${f(led[1])}" r="2.2" class="${i === 1 ? s.signal : s.ink}"/>`;
  }
  if (o.topLogo) {
    const [k, sz] = o.topLogo;
    out += flat(cx, cy, logo(k, x + w / 2 - sz / 2, y + d / 2 - sz / 2, sz), hgt);
  }
  return out;
}

/** A standing cylinder (a database) at local x, y. */
export function cyl(cx: number, cy: number, x: number, y: number, r: number, hgt: number, o: { top?: string; logo?: string } = {}): string {
  const [px, py] = proj(cx, cy, x, y);
  const rx = r * 1.2247, ry = r * 0.7071;
  let out = `<path d="M${f(px - rx)},${f(py - hgt)} L${f(px - rx)},${f(py)} A${f(rx)},${f(ry)} 0 0 0 ${f(px + rx)},${f(py)} L${f(px + rx)},${f(py - hgt)}" class="${s.r} ${s.st}"/>`;
  for (const k of [hgt * 0.36, hgt * 0.7]) out += `<path d="M${f(px - rx)},${f(py - k)} A${f(rx)},${f(ry)} 0 0 0 ${f(px + rx)},${f(py - k)}" class="${s.none} ${s.st}" opacity="0.7"/>`;
  out += `<ellipse cx="${f(px)}" cy="${f(py - hgt)}" rx="${f(rx)}" ry="${f(ry)}" class="${o.top ?? s.top} ${s.st}"/>`;
  if (o.logo) out += flat(cx, cy, logo(o.logo, x - r * 0.6, y - r * 0.6, r * 1.2), hgt);
  return out;
}

/** An app-icon tile lying flat on a plate (local coordinates; wrap in flat()). */
export function tile(x: number, y: number, sz: number, key: string, o: { fill?: string } = {}): string {
  const pad = sz * 0.2;
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(sz)}" height="${f(sz)}" rx="${f(sz * 0.26)}" class="${o.fill ?? s.mist} ${s.stHair}"/>${logo(key, x + pad, y + pad, sz - 2 * pad)}`;
}

export { s as isoClass };
