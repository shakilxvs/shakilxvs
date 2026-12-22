import type { CSSProperties } from "react";

export type PastelIndex = 1 | 2 | 3 | 4 | 5 | 6;

/** Inline style for a `.pastel` surface: `--pc` picks one of the six pastels. */
export function pastel(n: PastelIndex): CSSProperties {
  return { "--pc": `var(--p${n})` } as CSSProperties;
}
