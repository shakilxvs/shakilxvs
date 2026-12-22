import { isoClass as s, box, C, cyl, f, flat, plate, proj, S, tile } from "./iso";
import type { StationKind } from "./station-kinds";

export { STATION_KINDS, type StationKind } from "./station-kinds";

export const PRACTICE_GLYPHS = [
  { value: "product", label: "Product (stacked plates)" },
  { value: "commerce", label: "Commerce (parcel)" },
  { value: "websites", label: "Websites (page grid)" },
  { value: "ai", label: "AI (connected nodes)" },
  { value: "growth", label: "Growth (rising blocks)" },
  { value: "creative", label: "Creative (shapes)" },
] as const;
export type GlyphKind = (typeof PRACTICE_GLYPHS)[number]["value"];

const BY_SLUG: Record<string, GlyphKind> = {
  "product-engineering": "product",
  "commerce-engineering": "commerce",
  "websites-platforms": "websites",
  "ai-automation": "ai",
  "growth-marketing": "growth",
  "creative-studio": "creative",
};

/** The glyph for a practice: by its slug, else by keyword, else by its position. */
export function glyphFor(slug: string, index = 0): GlyphKind {
  if (BY_SLUG[slug]) return BY_SLUG[slug];
  const hit = PRACTICE_GLYPHS.find((g) => slug.includes(g.value));
  return hit?.value ?? PRACTICE_GLYPHS[index % PRACTICE_GLYPHS.length].value;
}

function glyphSvg(kind: GlyphKind): string {
  const cx = 36, cy = 42;
  const thin = (y: number, h: number, top: string) => plate(cx, y, h, 3, { r: 5, top });
  switch (kind) {
    case "product":
      return thin(54, 18, s.l) + thin(42, 18, s.top) + thin(30, 18, s.accent);
    case "commerce": {
      const a = proj(cx, cy + 6, 0, -15, 22), b = proj(cx, cy + 6, 0, 15, 22);
      return box(cx, cy + 6, -15, -15, 30, 30, 22) + `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" class="${s.tape}"/>`;
    }
    case "websites":
      return (
        plate(cx, cy + 2, 21, 4, { r: 6 }) +
        flat(cx, cy + 2, [[-16, -16], [1, -16], [-16, 1], [1, 1]].map(([x, y], k) => `<rect x="${x}" y="${y}" width="14" height="14" rx="3" class="${k ? s.l : s.accent} ${s.stHair}"/>`).join(""))
      );
    case "ai": {
      const n = [[-7, -7], [7, -5], [-3, 7]];
      return (
        box(cx, cy + 4, -13, -13, 26, 26, 24) +
        flat(cx, cy + 4, `<path d="M-7,-7 L7,-5 L-3,7 Z" class="${s.none} ${s.stHair}"/>` + n.map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="3.2" class="${k ? s.accent : s.signal} ${s.stHair}"/>`).join(""), 24)
      );
    }
    case "growth":
      return box(cx, cy + 6, -18, 6, 11, 11, 8) + box(cx, cy + 6, -6, -6, 11, 11, 17, { top: s.l }) + box(cx, cy + 6, 6, -18, 11, 11, 28, { top: s.accent });
    case "creative":
      return plate(cx, cy + 6, 19, 4, { r: 6 }) + cyl(cx, cy + 6, -6, 6, 8, 10, { top: s.signal }) + box(cx, cy + 6, 2, -14, 12, 12, 18, { top: s.l });
  }
}

/** A small isometric object for a practice (72×72). Decorative. */
export function PracticeGlyph({ kind, size = 72, className }: { kind: GlyphKind; size?: number; className?: string }) {
  return <svg viewBox="0 0 72 72" width={size} height={size} className={className} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: glyphSvg(kind) }} />;
}

/** What sits on a process step's plate (centred cx, cy; half-size 70). `k` = chosen technologies. */
function stationSvg(kind: StationKind, k: string[], cx: number, cy: number): string {
  const card = (x: number, y: number, w: number, h: number, cls: string = s.mist) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" class="${cls} ${s.stHair}"/>`;
  const bar = (x: number, y: number, w: number, cls: string) => `<rect x="${x}" y="${y}" width="${w}" height="5" rx="2.5" class="${cls}"/>`;
  switch (kind) {
    case "talk":
      return flat(cx, cy, card(-56, -48, 70, 34) + bar(-48, -38, 44, s.r) + bar(-48, -28, 30, s.r) + card(-20, -4, 70, 34, s.l) + bar(-12, 6, 48, s.accent) + bar(-12, 16, 28, s.accent) + (k[0] ? tile(-54, 16, 26, k[0]) : ""));
    case "scope":
      return flat(
        cx,
        cy,
        card(-58, -52, 52, 76) + bar(-51, -44, 30, s.accent) + `<rect x="-51" y="-34" width="38" height="24" rx="3" class="${s.l}"/>` + bar(-51, -4, 34, s.r) + bar(-51, 6, 22, s.r) +
          card(2, -40, 44, 64) + `<rect x="9" y="-32" width="30" height="18" rx="3" class="${s.l}"/>` + bar(9, -8, 26, s.r) + bar(9, 2, 18, s.r) + (k[0] ? tile(14, 32, 26, k[0]) : ""),
      );
    case "build": {
      const rows: [number, number, string][] = [[8, 34, s.l], [14, 46, s.accent], [14, 30, s.signal], [8, 52, s.l], [20, 24, s.r], [8, 40, s.l]];
      let g = card(-60, -56, 84, 70, s.deep) + rows.map(([x, w, c], i) => `<rect x="${-52 + x}" y="${-46 + i * 9}" width="${w}" height="4" rx="2" class="${c}"/>`).join("");
      g += k.slice(0, 2).map((key, i) => tile(-56 + i * 31, 24, 26, key)).join("");
      return flat(cx, cy, g) + cyl(cx, cy, 36, 30, 15, 22, k[2] ? { logo: k[2] } : {});
    }
    case "grow":
      return (
        flat(cx, cy, k.slice(0, 2).map((key, i) => tile(-56 + i * 32, 20 + i * 16, 26, key)).join("")) +
        box(cx, cy, -50, -52, 28, 36, 34, { slots: 2 }) +
        box(cx, cy, 6, -10, 11, 11, 10) + box(cx, cy, 20, -24, 11, 11, 20, { top: s.l }) + box(cx, cy, 34, -38, 11, 11, 32, { top: s.accent })
      );
  }
}

/** A process step drawn as one plate of the exploded view (viewBox 0 0 240 180). Decorative. */
export function ProcessStation({ kind, stack, className }: { kind: StationKind; stack: string[]; className?: string }) {
  const svg = plate(120, 96, 70, 8) + stationSvg(kind, stack, 120, 96);
  return <svg viewBox="0 0 240 180" className={className} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/**
 * The closing panel's drawing: your plate (a conversation) piped up to ours (a server and a
 * database). Decorative; colours come from the panel.
 */
export function HandoffDrawing({ className }: { className?: string }) {
  const lower = plate(150, 205, 62, 8) + stationSvg("talk", ["whatsapp"], 150, 205);
  const upper =
    plate(290, 100, 46, 7) +
    box(290, 100, -30, -30, 30, 34, 46, { slots: 3 }) +
    cyl(290, 100, 16, 6, 12, 18, { logo: "postgresql" });
  const pipe =
    `<path d="M246 199 L290 173.6 L290 154" class="${s.none} ${s.pipe}" stroke-dasharray="4 4"/>` +
    `<circle cx="268" cy="186.3" r="4.5" class="${s.signal} ${s.stHair}"/>`;
  return (
    <svg
      viewBox="28 18 352 268"
      className={className}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: pipe + lower + upper }}
    />
  );
}

/**
 * The 404 drawing: the exploded stack with its middle plate missing (a dashed outline where it
 * should be) and a packet stopped at the gap. Decorative.
 */
export function MissingPlateDrawing({ className }: { className?: string }) {
  const H = 60;
  const gap = `<rect x="${-H}" y="${-H}" width="${2 * H}" height="${2 * H}" rx="14" class="${s.none} ${s.stDash}"/>`;
  const top =
    plate(160, 62, H, 8) +
    flat(160, 62, tile(-44, -40, 26, "whatsapp") + tile(-10, -40, 26, "instagram") + tile(-44, -6, 26, "facebook") + tile(-10, -6, 26, "youtube"));
  const bottom = plate(160, 238, H, 8) + cyl(160, 238, -12, -8, 14, 22, { logo: "postgresql" }) + cyl(160, 238, 26, 18, 11, 16);
  // Pipes from the top plate's corners down to the bottom one, broken at the missing plate.
  const x1 = 160 - C * 2 * H + 10, x2 = 160 + C * 2 * H - 10;
  const pipe = (x: number) =>
    `<line x1="${f(x)}" y1="70" x2="${f(x)}" y2="126" class="${s.pipe}"/><line x1="${f(x)}" y1="174" x2="${f(x)}" y2="232" class="${s.pipe}"/>`;
  const stop = `<circle cx="${f(x2)}" cy="124" r="5" class="${s.signal} ${s.stHair}"/>`;
  return (
    <svg
      viewBox="40 0 240 300"
      className={className}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: pipe(x1) + pipe(x2) + bottom + flat(160, 150, gap) + top + stop }}
    />
  );
}

/**
 * The error page: a server stack on its plate, the pipe up to the page broken by an amber stop,
 * and the page's plate still dashed. Returned as markup: the client error boundary gets it inside
 * the error copy, so the drawing kit stays out of every page's JavaScript.
 */
export function stalledSvg(className: string): string {
  const H = 44;
  const page = flat(160, 62, `<rect x="${-H}" y="${-H}" width="${2 * H}" height="${2 * H}" rx="12" class="${s.none} ${s.stDash}"/>`);
  const base =
    plate(160, 232, 70, 9) +
    box(160, 232, -44, -40, 44, 44, 30, { slots: 3 }) +
    box(160, 202, -44, -40, 44, 44, 26, { slots: 2 }) +
    cyl(160, 232, 30, 16, 14, 20, { logo: "postgresql" });
  const [tx, ty] = proj(160, 176, -22, -18);
  const pipe = `<line x1="${f(tx)}" y1="${f(ty)}" x2="${f(tx)}" y2="${f(62 + H)}" class="${s.pipe}"/>`;
  const stop = `<circle cx="${f(tx)}" cy="${f((ty + 62 + H) / 2)}" r="6" class="${s.signal} ${s.stHair}"/>`;
  return `<svg viewBox="40 0 240 300" class="${className}" aria-hidden="true" focusable="false">${page}${pipe}${base}${stop}</svg>`;
}

/** The closed shop: parcels on a plate, one dashed slot still empty. Decorative. */
export function ParcelsDrawing({ className }: { className?: string }) {
  const slot = `<rect x="14" y="14" width="40" height="40" rx="8" class="${s.none} ${s.stDash}"/>`;
  const svg =
    plate(160, 200, 72, 9) +
    flat(160, 200, slot) +
    box(160, 200, -54, -46, 42, 42, 36) +
    box(160, 164, -48, -40, 30, 30, 24) +
    box(160, 200, -50, 8, 30, 30, 22) +
    box(160, 200, 4, -50, 36, 36, 28) +
    `<circle cx="${f(160 + C * (34 - 34))}" cy="${f(200 + S * (34 + 34) - 30)}" r="6" class="${s.signal} ${s.stHair}"/>`;
  return <svg viewBox="40 60 240 220" className={className} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: svg }} />;
}
