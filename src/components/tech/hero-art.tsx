import { isoClass as s, box, C, cyl, f, flat, plate, proj, S, tile, type Pt } from "./iso";
import { isHeroArt, type HeroArtKind } from "./hero-art-kinds";
import a from "./hero-art.module.css";

export { HERO_ART, type HeroArtKind } from "./hero-art-kinds";

/**
 * Page-hero drawings in the exploded-view language of the home hero: plates, standing objects
 * and accent pipes with an amber packet, every colour a theme token. One per page that had no
 * visual (contact, careers, services, payment); the site editor picks which one a hero shows and
 * which logos sit on its tiles. Decorative: the headline beside it says what the page is.
 * Server-only (logo paths come from the drawing kit).
 */

type Art = { box: string; body: string };

/** A group that assembles once on load (from `dy` px away), in order `n`. */
const layer = (n: number, dy: number, body: string) => `<g class="${a.ly}" style="--n:${n};--dy:${dy}px">${body}</g>`;
/** Pipes and packets: they fade in once the plates have landed. */
const wires = (body: string) => `<g class="${a.wire}">${body}</g>`;

const bar = (x: number, y: number, w: number, cls: string, h = 5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" class="${cls}"/>`;
const card = (x: number, y: number, w: number, h: number, cls: string = s.mist, r = 6) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${cls} ${s.stHair}"/>`;
const line = ([x1, y1]: Pt, [x2, y2]: Pt) => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" class="${s.pipe}"/>`;
const joint = ([x, y]: Pt) => `<circle cx="${f(x)}" cy="${f(y)}" r="3.2" class="${s.top} ${s.pipe}"/>`;
const packet = ([x, y]: Pt, r = 4.5) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" class="${s.signal} ${s.stHair}"/>`;
const mid = ([x1, y1]: Pt, [x2, y2]: Pt): Pt => [(x1 + x2) / 2, (y1 + y2) / 2];

/** A pipe from a point on a lower plate up and right to the underside of a higher plate's front corner. */
function riser(from: Pt, corner: Pt): string {
  // Along the plate's back edge (up-right in screen space) until under the corner, then straight up.
  const dx = corner[0] - from[0];
  const knee: Pt = [corner[0], from[1] - (dx * S) / C];
  return line(from, knee) + line(knee, corner) + joint(corner) + packet(mid(from, knee));
}

/** Contact: your brief (a five-step form) on the lower plate, piped up to our reply (a chat and a call). */
function brief(k: string[]): Art {
  const lo = { x: 140, y: 214 };
  const hi = { x: 266, y: 106 };
  const form =
    card(-54, -52, 70, 102) +
    bar(-46, -42, 34, s.accent, 6) +
    [-28, -10, 8].map((y) => `<rect x="-46" y="${y}" width="54" height="13" rx="3" class="${s.top} ${s.stHair}"/>`).join("") +
    bar(-46, 30, 28, s.accent, 10);
  const steps = [0, 1, 2, 3, 4].map((i) => `<circle cx="38" cy="${-46 + i * 11}" r="3.6" class="${i < 3 ? s.accent : s.none} ${s.stHair}"/>`).join("");
  const lower = plate(lo.x, lo.y, 62, 9) + flat(lo.x, lo.y, form + steps + (k[0] ? tile(22, 12, 30, k[0]) : ""));
  const chat = card(-40, -8, 44, 24) + bar(-33, 1, 28, s.r) + card(-26, 20, 48, 22, s.l) + bar(-19, 28, 32, s.accent);
  const upper =
    plate(hi.x, hi.y, 46, 8) +
    flat(hi.x, hi.y, chat) +
    box(hi.x, hi.y, 6, -40, 28, 28, 24, { top: s.l, ...(k[1] ? { topLogo: [k[1], 16] as [string, number] } : {}) });
  const from = proj(lo.x, lo.y, 46, -46);
  const corner: Pt = [hi.x, hi.y + 46 + 8];
  return { box: "24 50 330 244", body: layer(1, -16, upper) + layer(0, 16, lower) + wires(riser(from, corner)) };
}

/** Careers: four desks on one floor, each joined to the team's hub. */
function team(k: string[]): Art {
  const cx = 170, cy = 164, H = 92, T = 10, D = 22, DT = 4;
  const desks: Pt[] = [[-54, -54], [54, -54], [-54, 54], [54, 54]]; // back, right, left, front
  const floor = plate(cx, cy, H, T);
  const hub = proj(cx, cy, 0, 0);
  let links = "";
  desks.forEach(([x, y], i) => {
    const end = proj(cx, cy, x * 0.62, y * 0.62);
    links += `<line x1="${f(hub[0])}" y1="${f(hub[1])}" x2="${f(end[0])}" y2="${f(end[1])}" class="${s.pipe}" stroke-dasharray="4 4"/>`;
    if (i % 3 === 0) links += packet(mid(hub, end), 3.8);
  });
  const desk = ([x, y]: Pt, logoKey?: string) => {
    const [dx, dy] = proj(cx, cy, x, y);
    const c: Pt = [dx, dy - DT];
    return (
      plate(c[0], c[1], D, DT, { r: 6 }) +
      flat(c[0], c[1], `<rect x="-16" y="-9" width="18" height="12" rx="2" class="${s.mist} ${s.stHair}"/>` + (logoKey ? tile(4, -6, 15, logoKey) : "")) +
      box(c[0], c[1], -16, -16, 18, 4, 14, { top: s.l })
    );
  };
  const server = box(cx, cy, -16, -16, 32, 32, 36, { slots: 2, ...(k[0] ? { topLogo: [k[0], 18] as [string, number] } : {}) });
  const [back, right, left, front] = desks;
  const people = desk(back, k[1]) + desk(right, k[2]) + desk(left, k[3]) + server + desk(front, k[4]);
  return { box: "4 62 332 216", body: layer(0, 14, floor + links) + layer(1, -14, people) };
}

/** Services: build, launch and grow as three plates stepping up and to the right. */
function build(k: string[]): Art {
  const H = 46, T = 8, STEP = 110, RISE = 40;
  const c: Pt[] = [0, 1, 2].map((i) => [104 + C * STEP * i, 286 - S * STEP * i - RISE * i]);
  const rows: [number, number, string][] = [[6, 30, s.l], [10, 22, s.accent], [10, 30, s.signal], [6, 36, s.l]];
  const code = card(-38, -36, 52, 44, s.deep) + rows.map(([x, w, cls], i) => `<rect x="${-32 + x}" y="${-28 + i * 8}" width="${w}" height="4" rx="2" class="${cls}"/>`).join("");
  const p0 =
    plate(c[0][0], c[0][1], H, T) +
    flat(c[0][0], c[0][1], code + (k[0] ? tile(20, -34, 22, k[0]) : "") + (k[1] ? tile(20, -6, 22, k[1]) : "") + bar(-38, 18, 40, s.r) + bar(-38, 28, 26, s.r));
  const p1 =
    plate(c[1][0], c[1][1], H, T) +
    flat(c[1][0], c[1][1], k[2] ? tile(-36, 12, 24, k[2]) : "") +
    box(c[1][0], c[1][1], -8, -32, 22, 30, 30, { slots: 2 }) +
    box(c[1][0], c[1][1], 18, -32, 20, 30, 20, { slots: 1 }) +
    cyl(c[1][0], c[1][1], 16, 24, 11, 14);
  const p2 =
    plate(c[2][0], c[2][1], H, T) +
    flat(c[2][0], c[2][1], k[3] ? tile(14, 12, 24, k[3]) : "") +
    box(c[2][0], c[2][1], -30, 8, 14, 14, 10) +
    box(c[2][0], c[2][1], -12, -10, 14, 14, 20, { top: s.l }) +
    box(c[2][0], c[2][1], 6, -28, 14, 14, 32, { top: s.accent });
  let pipes = "";
  for (let i = 0; i < 2; i++) {
    for (const x of [-28, 28]) {
      const from = proj(c[i][0], c[i][1], x, -H);
      const [ex, ey] = proj(c[i + 1][0], c[i + 1][1], x, H);
      const to: Pt = [ex, ey + T];
      pipes += line(from, to) + joint(to);
      if (x > 0) pipes += packet(mid(from, to), 4);
    }
  }
  return { box: "16 40 366 308", body: layer(2, -18, p2) + layer(1, -9, p1) + layer(0, 0, p0) + wires(pipes) };
}

/** Payment: the invoice and its QR code on the lower plate, piped up to a card and coins. */
function payment(): Art {
  const lo = { x: 140, y: 214 };
  const hi = { x: 266, y: 106 };
  const lines = [-30, -21, -12, -3].map((y, i) => bar(-48, y, i % 2 ? 30 : 42, s.r, 4)).join("");
  const receipt =
    card(-56, -54, 62, 104, s.top) +
    bar(-48, -44, 26, s.accent, 6) +
    lines +
    `<line x1="-48" y1="10" x2="-2" y2="10" class="${s.stFaint}"/>` +
    bar(-48, 20, 20, s.r, 5) +
    bar(-22, 18, 20, s.accent, 9);
  // A QR code: three finder squares and a fixed scatter of modules (decorative, encodes nothing).
  const q = 4.4;
  const QR = ["1110101", "1010010", "1110111", "0001010", "1101011", "0110100", "1011101"];
  let qr = `<rect x="14" y="-48" width="40" height="40" rx="5" class="${s.top} ${s.stHair}"/>`;
  QR.forEach((row, r) => [...row].forEach((bit, col) => {
    if (bit === "1") qr += `<rect x="${f(18.6 + col * q)}" y="${f(-43.4 + r * q)}" width="${q - 0.6}" height="${q - 0.6}" rx="0.6" class="${s.ink}"/>`;
  }));
  const check = `<circle cx="34" cy="20" r="11" class="${s.accent} ${s.stHair}"/><path d="M28.5 20.5 l4 4 l7.5 -8" class="${s.none}" stroke="var(--surface, #fff)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  const lower = plate(lo.x, lo.y, 62, 9) + flat(lo.x, lo.y, receipt + qr + check);
  const bankCard =
    `<rect x="-38" y="-40" width="56" height="34" rx="5" class="${s.accent} ${s.stHair}"/>` +
    `<rect x="-30" y="-31" width="11" height="8" rx="2" class="${s.signal}"/>` +
    bar(-30, -17, 34, s.l, 4);
  const upper =
    plate(hi.x, hi.y, 46, 8) +
    flat(hi.x, hi.y, bankCard) +
    cyl(hi.x, hi.y, -12, 20, 12, 16, { top: s.signal }) +
    cyl(hi.x, hi.y, 18, 26, 10, 9, { top: s.signal });
  const from = proj(lo.x, lo.y, 46, -46);
  const corner: Pt = [hi.x, hi.y + 46 + 8];
  return { box: "24 50 330 244", body: layer(1, -16, upper) + layer(0, 16, lower) + wires(riser(from, corner)) };
}

const ART: Record<Exclude<HeroArtKind, "none">, (k: string[]) => Art> = { brief, team, build, payment };

/** A page hero's drawing, or nothing for "none" or an unknown kind. Decorative (aria-hidden). */
export function HeroArt({ kind, stack = [], className }: { kind: string | null | undefined; stack?: string[]; className?: string }) {
  if (!isHeroArt(kind)) return null;
  const { box: viewBox, body } = ART[kind](stack);
  return (
    <svg
      viewBox={viewBox}
      className={className ? `${a.svg} ${className}` : a.svg}
      data-art={kind}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: body }}
    />
  );
}
