import { isoClass as i, box, C, cyl, f, flat, plate, proj } from "@/components/tech/iso";

/**
 * The shop as an exploded view, top layer first: goods (parcels), digital files (sheets with a
 * download arrow) and cash on delivery (coins and a note), joined by the site's accent pipes.
 * Decorative; every colour follows the theme. `layer` classes let the page animate the plates.
 */
export function ShopStackDrawing({ className, layer }: { className?: string; layer?: string }) {
  const H = 56;
  const cx = 160;
  const [top, mid, bot] = [96, 182, 268];
  const g = (n: number, body: string) => `<g class="${layer ?? ""}" style="--n:${n}">${body}</g>`;

  // Goods: a taped parcel and a smaller box.
  const tapeA = proj(cx, top, -16, -30, 34);
  const tapeB = proj(cx, top, -16, 8, 34);
  const goods =
    plate(cx, top, H, 8) +
    box(cx, top, -36, -30, 40, 38, 34) +
    `<line x1="${f(tapeA[0])}" y1="${f(tapeA[1])}" x2="${f(tapeB[0])}" y2="${f(tapeB[1])}" class="${i.tape}"/>` +
    box(cx, top, 12, -16, 26, 26, 20, { top: i.l });

  // Digital: two sheets lying flat, the front one with a download arrow.
  const sheet = (x: number, y: number, cls: string) =>
    `<rect x="${x}" y="${y}" width="40" height="50" rx="6" class="${cls} ${i.stHair}"/>` +
    `<rect x="${x + 8}" y="${y + 9}" width="24" height="4" rx="2" class="${i.r}"/>` +
    `<rect x="${x + 8}" y="${y + 18}" width="16" height="4" rx="2" class="${i.r}"/>`;
  const digital =
    plate(cx, mid, H, 8) +
    flat(
      cx,
      mid,
      sheet(-40, -34, i.mist) +
        sheet(-2, -16, i.top) +
        `<path d="M18 14 v14 M12 22 l6 6 l6 -6" class="${i.none} ${i.pipe}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );

  // Cash on delivery: a note and two coins.
  const cash =
    plate(cx, bot, H, 8) +
    flat(cx, bot, `<rect x="-42" y="-38" width="56" height="34" rx="5" class="${i.l} ${i.stHair}"/><circle cx="-14" cy="-21" r="8" class="${i.none} ${i.stHair}"/>`) +
    cyl(cx, bot, 14, 4, 13, 12, { top: i.signal }) +
    cyl(cx, bot, -14, 24, 11, 8, { top: i.signal });

  // Pipes from corner to corner, with a packet on its way down.
  const xL = cx - C * 2 * H + 12;
  const xR = cx + C * 2 * H - 12;
  const pipe = (x: number) =>
    `<line x1="${f(x)}" y1="${top + 14}" x2="${f(x)}" y2="${mid - 7}" class="${i.pipe}"/><line x1="${f(x)}" y1="${mid + 14}" x2="${f(x)}" y2="${bot - 7}" class="${i.pipe}"/>`;
  const packet = `<circle cx="${f(xR)}" cy="${mid + 44}" r="5" class="${i.signal} ${i.stHair}"/>`;

  const svg = pipe(xL) + pipe(xR) + g(2, cash) + g(1, digital) + g(0, goods) + packet;
  return <svg viewBox="52 22 216 318" className={className} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: svg }} />;
}
