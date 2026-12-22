/**
 * Optical size for a logo on the "Worked with" wall, as a multiplier of the row height: wide
 * wordmarks render a touch shorter and compact marks a touch taller, so they read as one weight.
 */
export function markScale(width: number, height: number): number {
  const ratio = width / Math.max(1, height);
  return Math.round(Math.min(1.25, Math.max(0.8, Math.sqrt(3 / ratio))) * 100) / 100;
}
