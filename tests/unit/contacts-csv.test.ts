import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contactsCsv, mapHeaders, parseCsv, parseCsvRows, planImport } from "@/modules/contacts/csv";
import { mergeContact, normalizeEmail, parseType, splitName, strongerType } from "@/modules/contacts/rules";

describe("parseCsv", () => {
  it("reads a BOM, quoted commas, quoted line breaks, doubled quotes and CRLF", () => {
    const text = '\uFEFFEmail,Name,Note\r\n"a@x.com","Lopez, Ana","said ""hi""\r\nthen left"\r\nb@x.com,Bo,\r\n\r\n';
    expect(parseCsv(text)).toEqual([
      ["Email", "Name", "Note"],
      ["a@x.com", "Lopez, Ana", 'said "hi"\r\nthen left'],
      ["b@x.com", "Bo", ""],
    ]);
  });

  it("picks ; or tab when the header has no comma", () => {
    expect(parseCsv("email;name\na@x.com;Ana")).toEqual([
      ["email", "name"],
      ["a@x.com", "Ana"],
    ]);
    expect(parseCsv("email\tname\na@x.com\tAna")[1]).toEqual(["a@x.com", "Ana"]);
  });

  it("numbers rows by the file line they start on", () => {
    const rows = parseCsvRows('email,note\n\na@x.com,"two\nlines"\nb@x.com,x');
    expect(rows.map((r) => r.line)).toEqual([1, 3, 5]);
  });

  it("keeps the last cell of a file without a final newline", () => {
    expect(parseCsv("email\na@x.com")).toEqual([["email"], ["a@x.com"]]);
  });
});

describe("mapHeaders", () => {
  it("matches messy headers case- and space-insensitively", () => {
    expect(mapHeaders(["  E-Mail ", "Full Name", "PHONE NUMBER", "Type"])).toEqual({ email: 0, name: 1, phone: 2, type: 3 });
    expect(mapHeaders(["First_Name", "Last Name", "Email Address"])).toEqual({ first: 0, last: 1, email: 2 });
    expect(mapHeaders(["Work email", "Name"])).toEqual({ email: 0, name: 1 });
  });
});

describe("planImport", () => {
  it("skips bad emails (listed by line), counts duplicates, joins first and last names", () => {
    const text = [
      "First Name,Last Name,EMAIL,Phone",
      "Ana,Lopez,Ana@X.com,+1 555",
      "Bo,,not-an-email,",
      ",,,",
      "Ana again,,ana@x.com,",
      "Cy,Dee,<cy@y.org>,",
      ",, ,",
      "Dee,,,+1",
    ].join("\n");
    const plan = planImport(text, "general");
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.rows).toEqual([
      { email: "ana@x.com", name: "Ana Lopez", phone: "+1 555", type: "general" },
      { email: "cy@y.org", name: "Cy Dee", phone: "", type: "general" },
    ]);
    expect(plan.duplicates).toBe(1);
    expect(plan.invalid).toEqual([
      { line: 3, value: "not-an-email" },
      { line: 8, value: "" },
    ]);
  });

  it("uses a row's own type over the file default", () => {
    const plan = planImport("email,type\na@x.com,Clients\nb@x.com,applicant\nc@x.com,vip", "general");
    expect(plan.ok && plan.rows.map((r) => r.type)).toEqual(["client", "applicant", "general"]);
  });

  it("refuses a file without an email column", () => {
    expect(planImport("name,phone\nAna,1", "general")).toEqual({ ok: false, message: expect.stringContaining("No email column") });
    expect(planImport("", "general")).toEqual({ ok: false, message: "The file is empty." });
  });

  it("reads the owner's applicants file", () => {
    const path = new URL("../../../../Contacts/Applicants.csv", import.meta.url);
    if (!existsSync(path)) return;
    const plan = planImport(readFileSync(path, "utf8"), "applicant");
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.rows.length + plan.invalid.length + plan.duplicates).toBe(45);
    expect(plan.rows.every((r) => r.type === "applicant" && r.email === r.email.toLowerCase())).toBe(true);
    expect(plan.columns).toEqual(expect.arrayContaining(["email", "first", "last", "phone"]));
  });
});

describe("contactsCsv", () => {
  it("puts Email first with First/Last Name for Klaviyo, quotes cells and defuses formulas", () => {
    const csv = contactsCsv([
      { email: "a@x.com", name: "Ana Maria Lopez", phone: "+1 555", type: "client", source: "import", createdAt: new Date("2026-01-02T10:00:00Z") },
      { email: "b@x.com", name: '=HYPERLINK("x"), Bo', phone: "", type: "general", source: "order", createdAt: new Date("2026-03-04T00:00:00Z"), klaviyoHold: true },
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines[0]).toBe('"Email","First Name","Last Name","Name","Phone","Type","Source","Created","Klaviyo"');
    expect(lines[1]).toBe('"a@x.com","Ana","Maria Lopez","Ana Maria Lopez","+1 555","Client","import","2026-01-02","Sync"');
    expect(lines[2].endsWith('"2026-03-04","Admin only"')).toBe(true);
    expect(lines[2]).toContain(`"'=HYPERLINK(""x""),","Bo","'=HYPERLINK(""x""), Bo"`);
    // And it reads back through the importer, which ignores the Klaviyo column.
    const back = planImport(csv, "general");
    expect(back.ok && back.rows.map((r) => [r.email, r.type])).toEqual([
      ["a@x.com", "client"],
      ["b@x.com", "general"],
    ]);
    expect(back.ok && back.columns).not.toContain("klaviyo");
  });
});

describe("rules", () => {
  it("normalizes emails", () => {
    expect(normalizeEmail("  Ana <ANA@X.com> ")).toBe("ana@x.com");
    expect(normalizeEmail("mailto:Bo@Y.org")).toBe("bo@y.org");
  });

  it("ranks client over applicant over general", () => {
    expect(strongerType("general", "applicant")).toBe("applicant");
    expect(strongerType("client", "applicant")).toBe("client");
    expect(strongerType("applicant", "general")).toBe("applicant");
  });

  it("merges: fills blanks, never overwrites, never moves an owner's type", () => {
    expect(mergeContact({ name: "", phone: "", type: "general", typeLockedByOwner: false }, { name: "Ana", phone: "1", type: "client" })).toEqual({ name: "Ana", phone: "1", type: "client" });
    expect(mergeContact({ name: "Ana", phone: "1", type: "client", typeLockedByOwner: false }, { name: "Other", phone: "2", type: "general" })).toEqual({});
    expect(mergeContact({ name: "Ana", phone: "", type: "general", typeLockedByOwner: true }, { type: "client" })).toEqual({});
  });

  it("splits names and reads type words", () => {
    expect(splitName("  Ana   Maria Lopez ")).toEqual({ first: "Ana", last: "Maria Lopez" });
    expect(splitName("")).toEqual({ first: "", last: "" });
    expect([parseType("Applicants"), parseType("CLIENT"), parseType("general"), parseType("x")]).toEqual(["applicant", "client", "general", null]);
  });
});
