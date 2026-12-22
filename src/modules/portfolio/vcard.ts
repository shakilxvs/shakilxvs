import type { PortfolioData } from "./data";

/** vCard 3.0 text escaping (RFC 2426): backslash, comma, semicolon, newline. */
export function vcardEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

/** Lines longer than 75 octets are folded with CRLF + space (RFC 2425). */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = rest.slice(74);
  }
  out.push(rest);
  return out.join("\r\n ");
}

/** A contact card for "Save contact": name, title, the page address, and email or WhatsApp number. */
export function buildVcard(d: PortfolioData, pageUrl: string, photoUrl?: string | null): string {
  const parts = d.name.trim().split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : "";
  const first = parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] ?? "";
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `N:${vcardEscape(last)};${vcardEscape(first)};;;`, `FN:${vcardEscape(d.name)}`];
  if (d.title) lines.push(`TITLE:${vcardEscape(d.title)}`);
  lines.push("ORG:shakilxvs");
  if (d.contact.kind === "email" && d.contact.value) lines.push(`EMAIL;TYPE=INTERNET:${vcardEscape(d.contact.value)}`);
  if (d.contact.kind === "whatsapp" && d.contact.value) lines.push(`TEL;TYPE=CELL:${d.contact.value.replace(/[^0-9+]/g, "")}`);
  if (d.location) lines.push(`ADR;TYPE=WORK:;;;${vcardEscape(d.location)};;;`);
  lines.push(`URL:${pageUrl}`);
  if (photoUrl) lines.push(`PHOTO;VALUE=URI:${photoUrl}`);
  if (d.bio) lines.push(`NOTE:${vcardEscape(d.bio)}`);
  lines.push("END:VCARD");
  return lines.map(fold).join("\r\n") + "\r\n";
}
