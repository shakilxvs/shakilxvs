import type { ContactType } from "./types";
import { cleanName, cleanPhone, isValidEmail, normalizeEmail, parseType, splitName } from "./rules";

/**
 * Contacts CSV: a forgiving parser for the owner's files (any spreadsheet export), the import
 * plan shown before anything is saved, and the export. Pure, and safe to run in the browser.
 */

/** Most rows one import takes. */
export const IMPORT_MAX_ROWS = 50_000;

/**
 * RFC 4180 CSV → rows of cells, each with the file line it starts on (1-based). Handles a UTF-8
 * BOM, quoted commas, quoted line breaks, doubled quotes, CRLF or LF, and `;` or tab files (picked
 * from the first line when it has no comma). Blank rows are dropped.
 */
export function parseCsvRows(text: string): { line: number; cells: string[] }[] {
  const s = text.replace(/^\uFEFF/, "");
  const firstLine = s.slice(0, s.search(/\r?\n|$/));
  const sep = firstLine.includes(",") ? "," : firstLine.includes(";") ? ";" : firstLine.includes("\t") ? "\t" : ",";
  const rows: { line: number; cells: string[] }[] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const end = () => {
    row.push(cell);
    if (row.some((c) => c.trim() !== "")) rows.push({ line: start, cells: row });
    row = [];
    cell = "";
    start = line;
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else {
        if (c === "\n") line++;
        cell += c;
      }
      continue;
    }
    if (c === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      line++;
      end();
    } else cell += c;
  }
  if (cell !== "" || row.length) end();
  return rows;
}

/** CSV → rows of cells (blank rows dropped). */
export function parseCsv(text: string): string[][] {
  return parseCsvRows(text).map((r) => r.cells);
}

type Field = "email" | "name" | "first" | "last" | "phone" | "type";

const HEADERS: Record<Field, string[]> = {
  email: ["email", "e-mail", "email address", "e-mail address", "mail", "emailaddress"],
  name: ["name", "full name", "fullname", "contact name", "display name"],
  first: ["first name", "firstname", "first", "given name"],
  last: ["last name", "lastname", "last", "surname", "family name"],
  phone: ["phone", "phone number", "mobile", "mobile number", "telephone", "tel", "whatsapp", "phone no"],
  type: ["type", "identity", "contact type", "category", "group"],
};

const norm = (h: string) => h.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[_]+/g, " ").replace(/\s+/g, " ");

/** Header row → the column of each known field (case and spacing ignored). */
export function mapHeaders(header: string[]): Partial<Record<Field, number>> {
  const out: Partial<Record<Field, number>> = {};
  header.forEach((raw, i) => {
    const h = norm(raw);
    for (const [field, names] of Object.entries(HEADERS) as [Field, string[]][]) {
      if (out[field] === undefined && names.includes(h)) out[field] = i;
    }
  });
  // No header named "email": a column whose name contains "email" will do ("Work email").
  if (out.email === undefined) {
    const i = header.findIndex((h) => norm(h).includes("email") || norm(h).includes("e-mail"));
    if (i >= 0) out.email = i;
  }
  return out;
}

export type ImportRow = { email: string; name: string; phone: string; type: ContactType };
export type ImportPlan =
  | { ok: false; message: string }
  | {
      ok: true;
      rows: ImportRow[];
      /** Rows whose email is missing or malformed (1-based line numbers in the file). */
      invalid: { line: number; value: string }[];
      /** Later rows repeating an email already in the file (the first one is used). */
      duplicates: number;
      /** The columns that were recognised, for the preview. */
      columns: Field[];
    };

/**
 * A CSV file → the contacts it holds. Each row's type comes from its own "type" column when that
 * names one (general, applicant(s), client(s)), else the owner's default for the file.
 */
export function planImport(text: string, defaultType: ContactType): ImportPlan {
  const table = parseCsvRows(text);
  if (!table.length) return { ok: false, message: "The file is empty." };
  const cols = mapHeaders(table[0].cells);
  if (cols.email === undefined) return { ok: false, message: "No email column found. Name one column “Email”." };
  if (table.length - 1 > IMPORT_MAX_ROWS) return { ok: false, message: `Import at most ${IMPORT_MAX_ROWS.toLocaleString("en")} rows at a time.` };

  const cell = (r: string[], f: Field) => (cols[f] === undefined ? "" : (r[cols[f]!] ?? "").trim());
  const rows: ImportRow[] = [];
  const invalid: { line: number; value: string }[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  table.slice(1).forEach(({ line, cells: r }) => {
    const raw = cell(r, "email");
    const email = normalizeEmail(raw);
    if (!isValidEmail(email)) {
      invalid.push({ line, value: raw.slice(0, 80) });
      return;
    }
    if (seen.has(email)) {
      duplicates++;
      return;
    }
    seen.add(email);
    const full = cell(r, "name") || [cell(r, "first"), cell(r, "last")].filter(Boolean).join(" ");
    rows.push({ email, name: cleanName(full), phone: cleanPhone(cell(r, "phone")), type: parseType(cell(r, "type")) ?? defaultType });
  });
  return { ok: true, rows, invalid, duplicates, columns: (Object.keys(cols) as Field[]).filter((f) => cols[f] !== undefined) };
}

/** One CSV cell: quoted, and never read as a formula by a spreadsheet. */
export function csvCell(v: string | number | null | undefined): string {
  let s = v == null ? "" : String(v);
  // A phone number ("+34 637 163 909") is not a formula; anything else starting = + - @ is.
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s().-]+$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export type ExportContact = { email: string; name: string; phone: string; type: ContactType; source: string; createdAt: Date; klaviyoHold?: boolean };

/**
 * Export columns. Email first and First/Last Name, so Klaviyo (and most tools) map it unasked.
 * "Klaviyo" is last: "Admin only" (held) or "Sync". The importer ignores it like any unknown column.
 */
export const EXPORT_HEADER = ["Email", "First Name", "Last Name", "Name", "Phone", "Type", "Source", "Created", "Klaviyo"] as const;

const TYPE_OUT: Record<ContactType, string> = { general: "General", applicant: "Applicant", client: "Client" };

/** Contacts as CSV (UTF-8 with a BOM so Excel reads names correctly, CRLF lines). */
export function contactsCsv(rows: ExportContact[]): string {
  const lines = rows.map((r) => {
    const { first, last } = splitName(r.name);
    return [r.email, first, last, r.name, r.phone, TYPE_OUT[r.type] ?? r.type, r.source, r.createdAt.toISOString().slice(0, 10), r.klaviyoHold ? "Admin only" : "Sync"]
      .map(csvCell)
      .join(",");
  });
  return `\uFEFF${[EXPORT_HEADER.map(csvCell).join(","), ...lines].join("\r\n")}\r\n`;
}
