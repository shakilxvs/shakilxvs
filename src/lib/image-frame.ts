/**
 * Turns an image's crop and focus point (set in the editor) into a Cloudinary crop step.
 *
 * - `crop` is the part of the picture to keep, as fractions of its width and height.
 * - `focus` is the point that must stay in frame when a layout cuts the picture to a shape.
 *
 * With neither set, the layout's own crop (`fallback`) is returned unchanged, so an image saved
 * before crops existed renders exactly as before. Pure: used by the site and the editor.
 */
type Framable = { width: number; height: number; crop?: { x: number; y: number; w: number; h: number }; focus?: { x: number; y: number } };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The kept rectangle, in source pixels. */
function keptRect(img: Framable) {
  const c = img.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  return { x: c.x * img.width, y: c.y * img.height, w: c.w * img.width, h: c.h * img.height };
}

/**
 * A `c_crop` step for this image, or `fallback` when it has no crop or focus.
 * `aspect` (width / height) cuts the kept part to that shape around the focus point.
 */
export function cropStep(img: Framable, aspect?: number, fallback?: string): string | undefined {
  if (!img.crop && !img.focus) return fallback;
  const r = keptRect(img);
  let w = r.w;
  let h = r.h;
  if (aspect && aspect > 0) {
    if (r.w / r.h > aspect) w = r.h * aspect;
    else h = r.w / aspect;
  }
  const fx = img.focus ? img.focus.x * img.width : r.x + r.w / 2;
  const fy = img.focus ? img.focus.y * img.height : r.y + r.h / 2;
  const x = clamp(fx - w / 2, r.x, r.x + r.w - w);
  const y = clamp(fy - h / 2, r.y, r.y + r.h - h);
  const n = (v: number) => Math.max(0, Math.round(v));
  return `c_crop,x_${n(x)},y_${n(y)},w_${Math.max(1, n(w))},h_${Math.max(1, n(h))}`;
}

/** The size the picture has after its crop (for width/height attributes, no layout shift). */
export function framedSize(img: Framable): { width: number; height: number } {
  if (!img.crop) return { width: img.width, height: img.height };
  return { width: Math.max(1, Math.round(img.crop.w * img.width)), height: Math.max(1, Math.round(img.crop.h * img.height)) };
}

/** CSS object-position for a picture shown with object-fit: cover. */
export function focusPosition(img: Framable): string | undefined {
  return img.focus ? `${Math.round(img.focus.x * 100)}% ${Math.round(img.focus.y * 100)}%` : undefined;
}

/** A crop step from a layout's "c_fill,…,ar_4:5" string: the aspect it asks for, or undefined. */
export function aspectOf(step: string | undefined): number | undefined {
  const m = step?.match(/ar_(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) / Number(m[2]) : undefined;
}

/**
 * The crop step a layout should use for this image: the image's own crop and focus cut to the
 * layout's aspect, or the layout's step as it was.
 */
export function frameFor(img: Framable, layoutStep?: string): string | undefined {
  return cropStep(img, aspectOf(layoutStep), layoutStep);
}
