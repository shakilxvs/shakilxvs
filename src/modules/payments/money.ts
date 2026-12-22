/**
 * Money maths for invoices. Every amount is an integer number of minor units (cents, poisha),
 * so sums are exact. Quantities are integer hundredths (1.5 hours = 150), tax rates are basis
 * points (7.5% = 750). Rounding is half away from zero, once per line and once for tax.
 */

export const CURRENCIES = ["USD", "BDT"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Both currencies use two decimals. Kept per currency so a third one can differ. */
export const MINOR_DIGITS: Record<Currency, number> = { USD: 2, BDT: 2 };

/** Upper bound for any single amount (10 million in major units); totals stay inside a Postgres integer. */
export const MAX_MINOR = 1_000_000_000;
export const MAX_TOTAL_MINOR = 2_000_000_000;

export function isCurrency(v: unknown): v is Currency {
  return typeof v === "string" && (CURRENCIES as readonly string[]).includes(v);
}

/** Integer division by a positive divisor, rounding half away from zero. */
export function roundDiv(n: number, d: number): number {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d <= 0) throw new RangeError("roundDiv needs safe integers");
  const sign = n < 0 ? -1 : 1;
  const a = Math.abs(n);
  const q = Math.floor(a / d);
  const r = a - q * d;
  return sign * (r * 2 >= d ? q + 1 : q);
}

/**
 * "1,200.50" -> 120050 (for two-digit currencies). Accepts digits, commas as thousands
 * separators and at most the currency's number of decimals. Returns null for anything else,
 * negatives included.
 */
export function parseAmount(input: string, currency: Currency = "USD"): number | null {
  const digits = MINOR_DIGITS[currency];
  const s = input.trim().replace(/,(?=\d{3}(\D|$))/g, "");
  const m = s.match(new RegExp(`^(\\d{1,12})(?:\\.(\\d{1,${digits}}))?$`));
  if (!m) return null;
  const minor = Number(m[1]) * 10 ** digits + Number((m[2] ?? "").padEnd(digits, "0") || 0);
  return Number.isSafeInteger(minor) && minor <= MAX_MINOR ? minor : null;
}

/** "1.5" -> 150 (hundredths). Positive, at most two decimals, at most 100,000. */
export function parseQuantity(input: string): number | null {
  const m = input.trim().match(/^(\d{1,6})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const q = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0);
  return q > 0 && q <= 100_000_00 ? q : null;
}

/** Basis points from a percentage string: "7.5" -> 750. 0 to 100%, at most two decimals. */
export function parsePercent(input: string): number | null {
  const s = input.trim();
  if (s === "") return 0;
  const m = s.match(/^(\d{1,3})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0);
  return bp <= 10_000 ? bp : null;
}

/** 120050 -> "1,200.50". */
export function formatMinor(minor: number, currency: Currency = "USD"): string {
  const digits = MINOR_DIGITS[currency];
  const neg = minor < 0;
  const a = Math.abs(minor);
  const major = Math.floor(a / 10 ** digits);
  const frac = String(a % 10 ** digits).padStart(digits, "0");
  return `${neg ? "-" : ""}${major.toLocaleString("en-US")}${digits ? `.${frac}` : ""}`;
}

/** 120050, "USD" -> "USD 1,200.50". */
export function formatMoney(minor: number, currency: Currency): string {
  return `${currency} ${formatMinor(minor, currency)}`;
}

/** Hundredths -> "1.5". */
export function formatQuantity(q100: number): string {
  const whole = Math.floor(q100 / 100);
  const frac = q100 % 100;
  return frac ? `${whole}.${String(frac).padStart(2, "0").replace(/0$/, "")}` : String(whole);
}

/** Basis points -> "7.5". */
export function formatPercent(bp: number): string {
  return formatQuantity(bp);
}

export type LineInput = { quantity: number; unitMinor: number };

/** One line: quantity (hundredths) x unit price, rounded to a whole minor unit. */
export function lineTotal({ quantity, unitMinor }: LineInput): number {
  return roundDiv(quantity * unitMinor, 100);
}

export type Totals = {
  subtotalMinor: number;
  /** Clamped to the subtotal: a discount never makes the total negative. */
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
};

/** Subtotal, discount, tax on the discounted amount, and total. */
export function computeTotals(lines: readonly LineInput[], discountMinor: number, taxRateBp: number): Totals {
  const subtotalMinor = lines.reduce((sum, l) => sum + lineTotal(l), 0);
  const discount = Math.min(Math.max(0, discountMinor), subtotalMinor);
  const taxable = subtotalMinor - discount;
  const taxMinor = roundDiv(taxable * Math.max(0, taxRateBp), 10_000);
  return { subtotalMinor, discountMinor: discount, taxMinor, totalMinor: taxable + taxMinor };
}

/** What is still owed. Never negative (an overpayment shows as nothing due). */
export function amountDue(totalMinor: number, paidMinor: number): number {
  return Math.max(0, totalMinor - paidMinor);
}
