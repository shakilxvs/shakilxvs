import { describe, expect, it } from "vitest";
import { hashInviteToken, INVITE_TTL_MS, inviteState, looksLikeToken, newInviteToken } from "@/modules/people/invite-token";
import {
  applicationFieldErrors,
  applicationInput,
  buildApplicationSchema,
  DEFAULT_FIELDS,
  formDefSchema,
  snapshotAnswers,
  type FormFieldDef,
  type UploadRef,
} from "@/modules/recruitment/form-schema";
import { canMove, nextStage, previousStage, statusEmailFor } from "@/modules/recruitment/stages";
import {
  cloudinaryResponseSignature,
  privateDownloadUrl,
  signApplicantUpload,
  verifyApplicantUpload,
} from "@/modules/recruitment/uploads";

const KEYS = { cloud: "demo", apiKey: "123", apiSecret: "s3cret", folder: "shakilxvs" };
const TICKET = "t".repeat(40);

const FIELDS: FormFieldDef[] = [
  { key: "years", type: "number", label: "Years of experience", help: "", required: true, options: [], config: { min: 0, max: 50 } },
  { key: "stack", type: "multiselect", label: "Stack", help: "", required: true, options: ["React", "Go", "Rust"], config: { maxChoices: 2 } },
  { key: "start", type: "date", label: "Earliest start", help: "", required: false, options: [], config: {} },
  { key: "site", type: "url", label: "Portfolio", help: "", required: false, options: [], config: {} },
  { key: "phone", type: "phone", label: "Phone", help: "", required: false, options: [], config: {} },
  { key: "level", type: "select", label: "Level", help: "", required: true, options: ["Mid", "Senior"], config: {} },
  { key: "ok", type: "consent", label: "I can work UK hours", help: "", required: true, options: [], config: {} },
  { key: "cv", type: "file", label: "CV", help: "", required: true, options: [], config: { accept: "documents", maxMb: 5 } },
];

function fd(entries: [string, string][]) {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
}

const DOCS = ["pdf", "doc", "docx"];

function upload(overrides: Partial<UploadRef> = {}): UploadRef {
  const signed = signApplicantUpload(KEYS, DOCS, TICKET);
  const publicId = signed.fields.public_id;
  return {
    ticket: signed.ticket,
    publicId,
    version: 1700000000,
    signature: cloudinaryResponseSignature(publicId, 1700000000, KEYS.apiSecret),
    resourceType: "raw",
    format: "pdf",
    bytes: 120_000,
    name: "cv.pdf",
    ...overrides,
  };
}

const good = (): [string, string][] => [
  ["name", "Rafi Karim"],
  ["email", "rafi@example.com"],
  ["consent", "on"],
  ["f_years", "6"],
  ["f_stack", "React"],
  ["f_stack", "Go"],
  ["f_start", "2027-02-01"],
  ["f_site", "https://rafi.dev"],
  ["f_phone", ""],
  ["f_level", "Senior"],
  ["f_ok", "on"],
  ["f_cv", JSON.stringify([upload()])],
];

describe("application schema built from a form", () => {
  const schema = buildApplicationSchema(FIELDS);

  it("accepts a complete application and coerces values", () => {
    const res = schema.safeParse(applicationInput(FIELDS, fd(good())));
    expect(res.success).toBe(true);
    if (!res.success) return;
    expect(res.data.answers).toMatchObject({ f_years: 6, f_stack: ["React", "Go"], f_phone: null, f_level: "Senior" });
  });

  it("reports each broken answer under its FormData name", () => {
    const bad = good()
      .filter(([k]) => !["f_level", "f_ok", "consent"].includes(k))
      .map(([k, v]): [string, string] => (k === "f_years" ? [k, "80"] : k === "f_site" ? [k, "ftp://x"] : [k, v]));
    bad.push(["f_stack", "Rust"]);
    const res = schema.safeParse(applicationInput(FIELDS, fd(bad)));
    expect(res.success).toBe(false);
    if (res.success) return;
    const errors = applicationFieldErrors(res.error);
    expect(Object.keys(errors).sort()).toEqual(["consent", "f_level", "f_ok", "f_site", "f_stack", "f_years"]);
    expect(errors.f_years).toMatch(/50 or less/);
  });

  it("refuses choices that are not on the list", () => {
    const res = schema.safeParse(applicationInput(FIELDS, fd(good().map(([k, v]): [string, string] => (k === "f_level" ? [k, "Principal"] : [k, v])))));
    expect(res.success).toBe(false);
  });

  it("checks file size and format against the question", () => {
    const big = good().map(([k, v]): [string, string] => (k === "f_cv" ? [k, JSON.stringify([upload({ bytes: 6 * 1024 * 1024 })])] : [k, v]));
    const exe = good().map(([k, v]): [string, string] => (k === "f_cv" ? [k, JSON.stringify([upload({ format: "exe" })])] : [k, v]));
    expect(schema.safeParse(applicationInput(FIELDS, fd(big))).success).toBe(false);
    expect(schema.safeParse(applicationInput(FIELDS, fd(exe))).success).toBe(false);
  });

  it("makes a required file optional only when uploads are switched off", () => {
    const noFile = good().filter(([k]) => k !== "f_cv");
    expect(schema.safeParse(applicationInput(FIELDS, fd(noFile))).success).toBe(false);
    expect(buildApplicationSchema(FIELDS, { uploads: false }).safeParse(applicationInput(FIELDS, fd(noFile))).success).toBe(true);
  });

  it("snapshots answers with the question text and file names, never file links", () => {
    const res = schema.safeParse(applicationInput(FIELDS, fd(good())));
    if (!res.success) throw res.error;
    const snap = snapshotAnswers(FIELDS, res.data.answers);
    expect(snap.find((a) => a.key === "cv")).toEqual({ key: "cv", label: "CV", type: "file", value: ["cv.pdf"] });
    expect(JSON.stringify(snap)).not.toContain("cloudinary");
  });

  it("the default questions ask for a required CV", () => {
    expect(DEFAULT_FIELDS.find((f) => f.type === "file")).toMatchObject({ key: "cv", required: true });
  });
});

describe("form builder payload", () => {
  it("makes keys from labels, de-duplicates them and avoids the fixed fields", () => {
    const res = formDefSchema.parse({
      name: "Design roles",
      fields: [
        { type: "text", label: "Your email" },
        { type: "text", label: "Email" },
        { type: "text", label: "Email" },
        { type: "select", label: "Seniority", options: ["Mid", "Mid", "Senior"] },
      ],
    });
    const keys = res.fields.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).not.toContain("email");
    expect(res.fields[3].options).toEqual(["Mid", "Senior"]);
  });

  it("needs two choices for a choice question and min ≤ max for numbers", () => {
    expect(formDefSchema.safeParse({ name: "x", fields: [{ type: "select", label: "Pick", options: ["Only"] }] }).success).toBe(false);
    expect(formDefSchema.safeParse({ name: "x", fields: [{ type: "number", label: "N", config: { min: 5, max: 1 } }] }).success).toBe(false);
  });

  it("refuses unknown config keys and too many questions", () => {
    expect(formDefSchema.safeParse({ name: "x", fields: [{ type: "text", label: "A", config: { evil: 1 } }] }).success).toBe(false);
    const many = Array.from({ length: 51 }, (_, i) => ({ type: "text", label: `Q${i}` }));
    expect(formDefSchema.safeParse({ name: "x", fields: many }).success).toBe(false);
  });
});

describe("stage transitions", () => {
  it("moves freely between open stages", () => {
    expect(canMove("applied", "interview").ok).toBe(true);
    expect(canMove("final", "screening").ok).toBe(true);
  });

  it("hires only from Offer, and Hired is final", () => {
    expect(canMove("interview", "hired").ok).toBe(false);
    expect(canMove("offer", "hired").ok).toBe(true);
    expect(canMove("hired", "rejected").ok).toBe(false);
    expect(canMove("hired", "offer").ok).toBe(false);
  });

  it("closes from any open stage and restores only to where it was", () => {
    expect(canMove("assessment", "rejected").ok).toBe(true);
    expect(canMove("rejected", "assessment", "assessment").ok).toBe(true);
    expect(canMove("rejected", "offer", "assessment").ok).toBe(false);
    expect(canMove("withdrawn", "applied", null).ok).toBe(true);
    expect(canMove("rejected", "withdrawn", "applied").ok).toBe(true);
    expect(canMove("applied", "applied").ok).toBe(false);
  });

  it("knows the board's neighbours and which moves send a status email", () => {
    expect(nextStage("offer")).toBe("hired");
    expect(nextStage("hired")).toBeNull();
    expect(previousStage("applied")).toBeNull();
    expect(statusEmailFor("shortlisted")).toBe("shortlisted");
    expect(statusEmailFor("screening")).toBe("reviewing");
    expect(statusEmailFor("interview")).toBeNull();
  });
});

describe("invite tokens", () => {
  it("are 32 random bytes; only the hash is stored", () => {
    const a = newInviteToken();
    const b = newInviteToken();
    expect(looksLikeToken(a.token)).toBe(true);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toBe(hashInviteToken(a.token));
    expect(a.hash).not.toContain(a.token);
    expect(looksLikeToken("short")).toBe(false);
  });

  it("expire after 72 hours; revoked wins over accepted wins over expired", () => {
    const sent = new Date("2027-01-01T00:00:00Z");
    const i = { acceptedAt: null, revokedAt: null, expiresAt: new Date(sent.getTime() + INVITE_TTL_MS) };
    expect(inviteState(i, new Date(sent.getTime() + 71 * 3600_000))).toBe("open");
    expect(inviteState(i, new Date(sent.getTime() + 72 * 3600_000))).toBe("expired");
    expect(inviteState({ ...i, acceptedAt: sent }, sent)).toBe("accepted");
    expect(inviteState({ ...i, acceptedAt: sent, revokedAt: sent }, sent)).toBe("revoked");
  });
});

describe("private applicant uploads", () => {
  it("signs a private (authenticated) upload with a server-chosen id and formats", () => {
    const s = signApplicantUpload(KEYS, DOCS, TICKET);
    expect(s.fields).toMatchObject({ type: "authenticated", allowed_formats: "doc,docx,pdf", api_key: "123" });
    expect(s.fields.public_id).toMatch(/^shakilxvs\/applications\/[0-9a-f-]{36}$/);
  });

  it("verifies our ticket and Cloudinary's signature", () => {
    expect(verifyApplicantUpload(upload(), DOCS, KEYS, TICKET)).toEqual({ ok: true });
    expect(verifyApplicantUpload(upload({ publicId: "shakilxvs/applications/other" }), DOCS, KEYS, TICKET)).toMatchObject({ ok: false });
    expect(verifyApplicantUpload(upload({ signature: "0".repeat(40) }), DOCS, KEYS, TICKET)).toMatchObject({ ok: false, reason: "bad-signature" });
    expect(verifyApplicantUpload(upload(), ["jpg", "jpeg", "png", "webp"], KEYS, TICKET)).toMatchObject({ ok: false, reason: "wrong-kind" });
    expect(verifyApplicantUpload(upload(), DOCS, KEYS, "x".repeat(40))).toMatchObject({ ok: false, reason: "bad-ticket" });
    const late = Date.now() + 3 * 24 * 3600_000;
    expect(verifyApplicantUpload(upload(), DOCS, KEYS, TICKET, late)).toMatchObject({ ok: false, reason: "expired" });
  });

  it("opens files only through short-lived signed download links", () => {
    const now = Date.UTC(2027, 0, 1);
    const url = new URL(privateDownloadUrl(KEYS, { publicId: "shakilxvs/applications/abc", resourceType: "raw", format: "pdf" }, now));
    expect(url.origin + url.pathname).toBe("https://api.cloudinary.com/v1_1/demo/raw/download");
    expect(url.searchParams.get("type")).toBe("authenticated");
    expect(Number(url.searchParams.get("expires_at")) - Number(url.searchParams.get("timestamp"))).toBe(300);
    expect(url.searchParams.get("signature")).toMatch(/^[a-f0-9]{40}$/);
    expect(url.toString()).not.toContain(KEYS.apiSecret);
  });
});
