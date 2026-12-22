/** Money helpers. Amounts are integers in minor units (1 BDT = 100 poisha). */

export const CURRENCIES = ["BDT", "USD", "EUR", "GBP"] as const;
export type Currency = (typeof CURRENCIES)[number];

export function isCurrency(v: string): v is Currency {
  return (CURRENCIES as readonly string[]).includes(v);
}

/** 120000 BDT minor -> "৳1,200"; keeps decimals only when there are some. */
export function formatMoney(minor: number, currency: string): string {
  const whole = minor % 100 === 0;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(minor / 100);
  } catch {
    return `${currency} ${(minor / 100).toFixed(whole ? 0 : 2)}`;
  }
}

/** Plain number for CSV and form fields: 120050 -> "1200.50", 120000 -> "1200". */
export function toMajor(minor: number): string {
  return minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2);
}

/** Prices and order totals are Postgres integers (minor units): stay well under 2^31 - 1. */
export const MAX_ORDER_MINOR = 2_000_000_000;

/** "1,200.5" -> 120050. Returns null for anything that is not a non-negative amount up to 9,999,999.99. */
export function parseMajor(input: string): number | null {
  const s = input.replace(/[,\s]/g, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}
