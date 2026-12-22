import { createHash, createHmac } from "node:crypto";

/** Lowercased, trimmed address used for hashing and comparisons. */
export function normalizeAddress(address: string): string {
  return address.trim().toLowerCase();
}

/** The part after "@", for logs and stats. Never the local part. */
export function recipientDomain(address: string): string {
  const at = address.lastIndexOf("@");
  return at === -1 ? "unknown" : normalizeAddress(address.slice(at + 1));
}

/** Keyed hash of an address: lets the email center look a person up without storing the address. */
export function hashRecipient(address: string, key: string): string {
  return createHmac("sha256", key).update(normalizeAddress(address)).digest("hex");
}

/** JSON with sorted keys, so equal props always give the same idempotency key. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

/** Default idempotency key: same template, recipient and props within the window = same email. */
export function deriveIdempotencyKey(template: string, address: string, props: unknown): string {
  const digest = createHash("sha256")
    .update(`${template}\n${normalizeAddress(address)}\n${stableStringify(props)}`)
    .digest("hex");
  return `${template}/${digest.slice(0, 40)}`;
}
