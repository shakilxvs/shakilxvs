import type { AnswerSnapshot } from "@/lib/db/schema";
import { compoundText } from "./form-schema";

/** One answer as plain text (admin view and CSV). Files are their names; nothing is linked. */
export function answerText(a: AnswerSnapshot): string {
  if (a.value === null || a.value === "") return "";
  // A checkbox question ("I can work weekends"): ticked or not.
  if (a.type === "consent") return a.value ? "Yes" : "No";
  if (Array.isArray(a.value)) return a.value.join(", ");
  // An address or an amount: its parts in one line.
  if (typeof a.value === "object") return compoundText(a.type, a.value);
  return String(a.value);
}

/** One CSV cell: quoted, and never read as a formula by a spreadsheet. */
export function csvCell(v: string | number | null | undefined): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export type ExportRow = {
  ref: string;
  createdAt: Date;
  jobTitle: string;
  stage: string;
  rating: number | null;
  name: string;
  email: string;
  answers: AnswerSnapshot[] | null;
};

/**
 * Applications as CSV: the fixed columns, then one column per question. Questions are matched by
 * their key across roles and forms, in the order they first appear; the header is the question's
 * label as it was asked. A BOM keeps Excel on UTF-8.
 */
export function applicationsCsv(rows: ExportRow[]): string {
  const questions = new Map<string, string>();
  for (const r of rows) for (const a of r.answers ?? []) if (!questions.has(a.key)) questions.set(a.key, a.label);
  const keys = [...questions.keys()];
  const head = ["Reference", "Applied", "Role", "Stage", "Rating", "Name", "Email", ...questions.values()];
  const lines = rows.map((r) => {
    const byKey = new Map((r.answers ?? []).map((a) => [a.key, answerText(a)]));
    return [r.ref, r.createdAt.toISOString(), r.jobTitle, r.stage, r.rating ?? "", r.name, r.email, ...keys.map((k) => byKey.get(k) ?? "")]
      .map(csvCell)
      .join(",");
  });
  return `\uFEFF${[head.map(csvCell).join(","), ...lines].join("\r\n")}\r\n`;
}
