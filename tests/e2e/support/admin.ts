import { createHmac } from "node:crypto";

/** Test-only admin for the local e2e database. Never used outside `.data/e2e`. */
export const E2E_ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? "e2e-admin@example.com",
  password: process.env.E2E_ADMIN_PASSWORD ?? "e2e-only-password-0000",
};

export const ADMIN_STATE = "test-results/.auth/admin.json";

/** Fake Cloudinary keys for the e2e server. Tests stand in for Cloudinary with page.route. */
export const E2E_CLOUDINARY = { apiKey: "e2e-cloudinary-key", apiSecret: "e2e-cloudinary-secret" };

/** RFC 6238 TOTP (SHA-1, 6 digits, 30 s) from a base32 secret, like an authenticator app. */
export function totp(base32: string, now = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of base32.replace(/=+$/, "").toUpperCase()) {
    const v = alphabet.indexOf(c);
    if (v < 0) throw new Error("bad base32");
    bits += v.toString(2).padStart(5, "0");
  }
  const bytes = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / 30)));
  const h = createHmac("sha1", bytes).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}
