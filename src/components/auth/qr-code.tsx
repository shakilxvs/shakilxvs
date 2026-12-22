import { encode } from "uqr";

/**
 * A QR code drawn as one inline SVG path, encoded on this machine (no image service sees the data).
 * Dark modules on a white tile with a 4-module quiet zone, in light and dark mode, so every scanner reads it.
 */
export function QrCode({ value, label, size = 208 }: { value: string; label: string; size?: number }) {
  const { data } = encode(value, { ecc: "M", border: 4 });
  const n = data.length;
  let d = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      // One horizontal run per row segment keeps the path short.
      if (!data[y][x]) continue;
      let w = 1;
      while (x + w < n && data[y][x + w]) w++;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w - 1;
    }
  }
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${n} ${n}`}
      shapeRendering="crispEdges"
      className="block rounded-[14px] bg-white"
      data-qr
    >
      <path d={d} fill="#000" />
    </svg>
  );
}
