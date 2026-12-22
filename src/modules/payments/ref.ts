import { randomBytes } from "node:crypto";

/**
 * Public invoice reference for /pay/<ref>. 15 random bytes (120 bits) in lowercase base32:
 * 24 characters, unguessable and safe in a URL. The human invoice number (SX-0001) is
 * separate and never opens the pay page.
 */
const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";
export const REF_LENGTH = 24;
export const REF_PATTERN = /^[a-z2-7]{24}$/;

export function base32(bytes: Uint8Array): string {
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (const b of bytes) {
    buffer = (buffer << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}

export function newInvoiceRef(random: (n: number) => Uint8Array = randomBytes): string {
  return base32(random(15));
}

/** Cheap shape check before any database lookup. */
export function isInvoiceRef(v: unknown): v is string {
  return typeof v === "string" && REF_PATTERN.test(v);
}

/** "SX-0042" from 42. */
export function invoiceNumber(n: number): string {
  return `SX-${String(n).padStart(4, "0")}`;
}

/** "RC-0007" from 7. */
export function receiptNumber(n: number): string {
  return `RC-${String(n).padStart(4, "0")}`;
}

/** 42 from "SX-0042"; 0 for anything else. */
export function numberSeq(v: string | null | undefined): number {
  const m = (v ?? "").match(/^[A-Z]{2}-(\d+)$/);
  return m ? Number(m[1]) : 0;
}
