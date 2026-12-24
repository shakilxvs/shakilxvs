import type { ContactType } from "./types";

/** Pure contact rules: shared by automatic capture, CSV import and their tests. */

const EMAIL = /^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@<>(),;:"[\]\\]{2,}$/;

/** Lowercased, trimmed, "Ana <ana@x.com>" and "mailto:" unwrapped. */
export function normalizeEmail(raw: string): string {
  const v = (raw.match(/<([^>]+)>/)?.[1] ?? raw).trim().replace(/^mailto:/i, "");
  return v.toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && EMAIL.test(email);
}

const RANK: Record<ContactType, number> = { general: 1, applicant: 2, client: 3 };

/** client beats applicant beats general. */
export function strongerType(a: ContactType, b: ContactType): ContactType {
  return RANK[b] > RANK[a] ? b : a;
}

export const cleanName = (v: string | null | undefined) => (v ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
export const cleanPhone = (v: string | null | undefined) => (v ?? "").replace(/\s+/g, " ").trim().slice(0, 40);

export type ExistingContact = { name: string; phone: string; type: ContactType; typeLockedByOwner: boolean };
export type IncomingContact = { name?: string | null; phone?: string | null; type: ContactType };

/**
 * What changes when a known contact shows up again: the type only moves up (and never when the
 * owner set it by hand), a blank name or phone is filled, an existing one is never overwritten.
 * Returns only the fields that change (lastSeenAt is always bumped by the caller).
 */
export function mergeContact(existing: ExistingContact, incoming: IncomingContact): Partial<Pick<ExistingContact, "name" | "phone" | "type">> {
  const out: Partial<Pick<ExistingContact, "name" | "phone" | "type">> = {};
  const name = cleanName(incoming.name);
  const phone = cleanPhone(incoming.phone);
  if (!existing.name && name) out.name = name;
  if (!existing.phone && phone) out.phone = phone;
  if (!existing.typeLockedByOwner) {
    const next = strongerType(existing.type, incoming.type);
    if (next !== existing.type) out.type = next;
  }
  return out;
}

/** "Ana Maria Lopez" → first "Ana", last "Maria Lopez" (for Klaviyo-style exports). */
export function splitName(name: string): { first: string; last: string } {
  const parts = cleanName(name).split(" ").filter(Boolean);
  if (!parts.length) return { first: "", last: "" };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

export const TYPE_LABEL: Record<ContactType, string> = { general: "General", applicant: "Applicant", client: "Client" };

/** A type written in a CSV cell ("Clients", "applicant", "General") → a contact type. */
export function parseType(raw: string | null | undefined): ContactType | null {
  const v = (raw ?? "").trim().toLowerCase().replace(/s$/, "");
  if (v === "general") return "general";
  if (v === "applicant") return "applicant";
  if (v === "client" || v === "customer") return "client";
  return null;
}

/** Where a contact first came from, in words. */
export const SOURCE_LABEL: Record<string, string> = {
  application: "Application",
  inquiry: "Project brief",
  contact: "Contact form",
  order: "Shop order",
  payment: "Invoice",
  newsletter: "Newsletter",
  assistant: "Assistant",
  review: "Review",
  import: "Import",
  manual: "Added by you",
};
export const sourceLabel = (s: string) => SOURCE_LABEL[s] ?? s;
