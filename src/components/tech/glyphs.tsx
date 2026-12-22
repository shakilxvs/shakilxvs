import { isoClass as s, box, cyl, f, flat, plate, proj, tile } from "./iso";

export const PRACTICE_GLYPHS = [
  { value: "product", label: "Product (stacked plates)" },
  { value: "commerce", label: "Commerce (parcel)" },
  { value: "websites", label: "Websites (page grid)" },
  { value: "ai", label: "AI (connected nodes)" },
  { value: "growth", label: "Growth (rising blocks)" },
  { value: "creative", label: "Creative (shapes)" },
] as const;
export type GlyphKind = (typeof PRACTICE_GLYPHS)[number]["value"];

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

export const STATION_KINDS = [
  { value: "talk", label: "Talk (notes and a chat)" },
  { value: "scope", label: "Scope (wireframes)" },
  { value: "build", label: "Build (code and data)" },
  { value: "grow", label: "Grow (servers and charts)" },
] as const;
export type StationKind = (typeof STATION_KINDS)[number]["value"];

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
